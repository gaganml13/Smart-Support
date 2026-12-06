"""Retrain the classifier with agent corrections; used by POST /retrain (app.py).

    python retrain.py corrections.json      [{"text": "...", "category": "..."}, ...]

Training data = data/tickets.csv minus the fixed test set (data/test_set.csv), plus every
correction received so far (data/corrections.csv), weighted 2x. The candidate replaces the
live model only if its accuracy on the fixed test set is strictly higher. Accepted models
get a new version in models/registry.json; every attempt is listed under "runs".
"""
import json
import os
import re
import sys
from datetime import datetime, timezone

import joblib
import pandas as pd
import sklearn
from sklearn.metrics import accuracy_score, f1_score

from text_utils import basic_clean
from train import MODELS_DIR, REGISTRY, ROOT, TEST_SET, TICKETS, build_pipeline, load_registry

CORRECTIONS = ROOT / "data" / "corrections.csv"
CORRECTION_WEIGHT = 2.0
MIN_NEW_CLASS = 10  # a category the model never had needs this many corrections to be added
MAX_RUNS = 200

# Same mapping as toCategory() in backend/src/services/pipeline.js: dataset labels -> backend categories
BACKEND_CATEGORIES = ("billing", "technical", "account", "shipping", "refund", "feature_request", "general")
CATEGORY_HINTS = [
    ("refund", r"refund|money back|reimburs|chargeback"),
    ("billing", r"bill|invoice|payment|charge|subscription|pricing|price"),
    ("shipping", r"ship|deliver|parcel|package|track|courier|logistic|order status"),
    ("account", r"account|login|log in|sign in|password|access|cancel|2fa|auth"),
    ("technical", r"tech|bug|error|software|hardware|network|outage|crash|integration|product issue|it support"),
    ("feature_request", r"feature|suggestion|enhancement|idea"),
]


class RetrainError(Exception):
    """Retraining cannot run (missing data or model, nothing usable)."""


def label_key(label) -> str:
    return re.sub(r"[\s-]+", "_", str(label or "").strip().lower())


def to_backend_category(label) -> str:
    key = label_key(label)
    if key in BACKEND_CATEGORIES:
        return key
    text = key.replace("_", " ")
    return next((name for name, rx in CATEGORY_HINTS if re.search(rx, text)), "general")


def text_key(series: pd.Series) -> pd.Series:
    return series.map(lambda t: basic_clean(t).lower())


def write_atomic(path, write):
    tmp = path.with_name(path.name + ".tmp")
    write(tmp)
    os.replace(tmp, path)


def store_corrections(items: list[dict]) -> pd.DataFrame:
    """Add to data/corrections.csv; the latest category for a text wins."""
    new = pd.DataFrame(items, columns=["text", "category"])
    new["text"] = new["text"].map(basic_clean)
    new["category"] = new["category"].map(label_key)
    new = new[(new["text"] != "") & (new["category"] != "")]
    if CORRECTIONS.exists():
        new = pd.concat([pd.read_csv(CORRECTIONS, dtype=str).dropna(), new], ignore_index=True)
    merged = new[~text_key(new["text"]).duplicated(keep="last")].reset_index(drop=True)
    write_atomic(CORRECTIONS, lambda p: merged.to_csv(p, index=False))
    return merged


def map_labels(corrections: pd.DataFrame, model) -> pd.DataFrame:
    """Translate backend categories into the model's labels (column "label"). When several
    labels map to one category, take the one the live model finds most likely for that text."""
    classes = [str(c) for c in model.classes_]
    proba = model.predict_proba(corrections["text"]) if len(corrections) else []
    labels = []
    for category, p in zip(corrections["category"], proba):
        if category in classes:
            labels.append(category)
            continue
        options = [i for i, c in enumerate(classes) if to_backend_category(c) == category]
        labels.append(classes[max(options, key=lambda i: p[i])] if options else None)
    out = corrections.assign(label=pd.Series(labels, index=corrections.index, dtype=object))
    unmapped = out["label"].isna()
    counts = out.loc[unmapped, "category"].value_counts()
    enough = unmapped & out["category"].isin(counts[counts >= MIN_NEW_CLASS].index)
    out.loc[enough, "label"] = out.loc[enough, "category"]
    return out


def retrain(items: list[dict], live_pipeline, live_entry: dict):
    """Train a candidate and keep it if it beats the live model.
    Returns (result, new_pipeline_or_None, new_registry_entry_or_None)."""
    missing = [f"data/{p.name}" for p in (TICKETS, TEST_SET) if not p.exists()]
    if missing:
        raise RetrainError(f"Missing {', '.join(missing)}. Run data/prepare_data.py and train.py first.")

    base = pd.read_csv(TICKETS).dropna(subset=["text", "category"])
    test = pd.read_csv(TEST_SET).dropna(subset=["text", "category"])
    base["category"] = base["category"].astype(str)
    test["category"] = test["category"].astype(str)
    test_texts = set(text_key(test["text"]))

    corrections = store_corrections(items)
    in_test = text_key(corrections["text"]).isin(test_texts)  # never train on test rows
    usable = map_labels(corrections[~in_test], live_pipeline).dropna(subset=["label"])
    if usable.empty:
        raise RetrainError("No usable corrections (all are in the test set or have unknown categories).")

    # a corrected text replaces its original row
    base_keys = text_key(base["text"])
    base = base[~base_keys.isin(test_texts) & ~base_keys.isin(set(text_key(usable["text"])))]
    counts = base["category"].value_counts()
    base = base[base["category"].isin(counts[counts >= 2].index)]

    X = pd.concat([base["text"], usable["text"]], ignore_index=True)
    y = pd.concat([base["category"], usable["label"].astype(str)], ignore_index=True)
    weights = [1.0] * len(base) + [CORRECTION_WEIGHT] * len(usable)

    C = float(live_entry.get("params", {}).get("C", 5.0))
    candidate = build_pipeline(C)
    candidate.fit(X, y, clf__sample_weight=weights)

    predicted = candidate.predict(test["text"])
    accuracy = float(accuracy_score(test["category"], predicted))
    macro_f1 = float(f1_score(test["category"], predicted, average="macro", zero_division=0))
    previous = float(accuracy_score(test["category"], live_pipeline.predict(test["text"])))
    accepted = accuracy > previous

    now = datetime.now(timezone.utc).isoformat(timespec="seconds")
    registry = load_registry()
    entry = None
    if accepted:
        version = max((m["version"] for m in registry["models"]), default=0) + 1
        entry = {
            "version": version,
            "file": f"model_v{version}.joblib",
            "accuracy": round(accuracy, 4),
            "macro_f1": round(macro_f1, 4),
            "date": now,
            "n_corrections": int(len(usable)),
            "n_train": int(len(X)),
            "n_test": int(len(test)),
            "classes": [str(c) for c in candidate.classes_],
            "params": {"C": C, "ngram_range": [1, 2]},
            "sklearn_version": sklearn.__version__,
            "source": "retrain",
        }
        payload = {"pipeline": candidate, "version": version, "trained_at": now,
                   "sklearn_version": sklearn.__version__}
        write_atomic(MODELS_DIR / entry["file"], lambda p: joblib.dump(payload, p))
        registry["models"].append(entry)
        registry["latest"] = version

    result = {
        "accepted": accepted,
        "version": entry["version"] if entry else live_entry["version"],
        "previous_version": live_entry["version"],
        "accuracy": round(accuracy, 4),
        "previous_accuracy": round(previous, 4),
        "macro_f1": round(macro_f1, 4),
        "date": now,
        "n_received": len(items),
        "n_corrections": int(len(usable)),
        "n_skipped": int(len(corrections) - len(usable)),
        "n_train": int(len(X)),
        "n_test": int(len(test)),
    }
    registry["runs"] = (registry.get("runs", []) + [result])[-MAX_RUNS:]
    write_atomic(REGISTRY, lambda p: p.write_text(json.dumps(registry, indent=2), encoding="utf-8"))
    return result, candidate if accepted else None, entry


def main():
    if len(sys.argv) != 2:
        sys.exit(__doc__)
    registry = load_registry()
    live = next((m for m in registry["models"] if m["version"] == registry["latest"]), None)
    if live is None:
        sys.exit("No trained model. Run train.py first.")
    pipeline = joblib.load(MODELS_DIR / live["file"])["pipeline"]
    with open(sys.argv[1], encoding="utf-8-sig") as f:
        items = json.load(f)
    try:
        result, _, _ = retrain(items, pipeline, live)
    except RetrainError as exc:
        sys.exit(str(exc))
    print(json.dumps(result, indent=2))


if __name__ == "__main__":
    main()
