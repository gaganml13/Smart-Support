"""Train the ticket category classifier: TF-IDF (1-2 grams) + LogisticRegression.

Run from ml-service/ with the venv active (after data/prepare_data.py):
    python train.py            train on data/tickets.csv
    python train.py --C 2      change regularisation (higher = fits training data harder)

Writes:
    models/model_v<N>.joblib   the fitted pipeline (cleaning + TF-IDF + classifier)
    models/registry.json       version, accuracy, macro F1, date, classes for every run
    data/test_set.csv          the 20% hold-out split, reused to compare retrained models
"""
import argparse
import json
import sys
from datetime import datetime, timezone
from pathlib import Path

import joblib
import pandas as pd
import sklearn
from sklearn.feature_extraction.text import TfidfVectorizer
from sklearn.linear_model import LogisticRegression
from sklearn.metrics import accuracy_score, classification_report, confusion_matrix, f1_score
from sklearn.model_selection import train_test_split
from sklearn.pipeline import Pipeline

from text_utils import STOP_WORDS, normalize

ROOT = Path(__file__).resolve().parent
TICKETS = ROOT / "data" / "tickets.csv"
TEST_SET = ROOT / "data" / "test_set.csv"
MODELS_DIR = ROOT / "models"
REGISTRY = MODELS_DIR / "registry.json"
SEED = 42


def load_registry() -> dict:
    if REGISTRY.exists():
        return json.loads(REGISTRY.read_text(encoding="utf-8"))
    return {"latest": None, "models": []}


def build_pipeline(C: float) -> Pipeline:
    return Pipeline([
        ("tfidf", TfidfVectorizer(
            preprocessor=normalize,   # same cleaning at train and predict time
            stop_words=STOP_WORDS,    # English stop words, keeping "not", "down", "no"...
            ngram_range=(1, 2),
            min_df=2,
            max_df=0.95,
            sublinear_tf=True,
            max_features=100_000,
        )),
        ("clf", LogisticRegression(C=C, max_iter=2000, class_weight="balanced")),
    ])


def main():
    ap = argparse.ArgumentParser(description=__doc__, formatter_class=argparse.RawDescriptionHelpFormatter)
    ap.add_argument("--C", type=float, default=5.0, help="LogisticRegression C (default 5.0)")
    args = ap.parse_args()

    if not TICKETS.exists():
        sys.exit(f"{TICKETS} not found. Run: python data/prepare_data.py")
    df = pd.read_csv(TICKETS).dropna(subset=["text", "category"])
    df["category"] = df["category"].astype(str)

    counts = df["category"].value_counts()
    too_small = counts[counts < 2]
    if len(too_small):  # stratified split needs at least 2 rows per class
        print(f"Skipping categories with < 2 rows: {', '.join(too_small.index)}")
        df = df[~df["category"].isin(too_small.index)]

    X_train, X_test, y_train, y_test = train_test_split(
        df["text"], df["category"], test_size=0.2, stratify=df["category"], random_state=SEED)
    print(f"Training on {len(X_train):,} tickets, testing on {len(X_test):,} "
          f"({df['category'].nunique()} categories)...")

    pipeline = build_pipeline(args.C)
    pipeline.fit(X_train, y_train)
    y_pred = pipeline.predict(X_test)

    labels = list(pipeline.classes_)
    accuracy = accuracy_score(y_test, y_pred)
    macro_f1 = f1_score(y_test, y_pred, average="macro")

    print("\nClassification report")
    print(classification_report(y_test, y_pred, digits=3, zero_division=0))
    print("Confusion matrix (rows = true, columns = predicted)")
    cm = pd.DataFrame(confusion_matrix(y_test, y_pred, labels=labels), index=labels, columns=labels)
    with pd.option_context("display.width", 250, "display.max_columns", None):
        print(cm.to_string())
    print(f"\nAccuracy: {accuracy:.4f}   Macro F1: {macro_f1:.4f}")

    # --- Save versioned model + registry ---
    MODELS_DIR.mkdir(exist_ok=True)
    registry = load_registry()
    version = max((m["version"] for m in registry["models"]), default=0) + 1
    model_file = f"model_v{version}.joblib"
    trained_at = datetime.now(timezone.utc).isoformat(timespec="seconds")

    joblib.dump({
        "pipeline": pipeline,
        "version": version,
        "trained_at": trained_at,
        "sklearn_version": sklearn.__version__,
    }, MODELS_DIR / model_file)

    registry["models"].append({
        "version": version,
        "file": model_file,
        "accuracy": round(accuracy, 4),
        "macro_f1": round(macro_f1, 4),
        "date": trained_at,
        "n_train": int(len(X_train)),
        "n_test": int(len(X_test)),
        "classes": labels,
        "params": {"C": args.C, "ngram_range": [1, 2]},
        "sklearn_version": sklearn.__version__,
    })
    registry["latest"] = version
    REGISTRY.write_text(json.dumps(registry, indent=2), encoding="utf-8")

    pd.DataFrame({"text": X_test, "category": y_test}).to_csv(TEST_SET, index=False)

    print(f"\nSaved models/{model_file} (version {version}) and updated models/registry.json")
    print(f"Saved test split to data/test_set.csv ({len(X_test):,} rows)")
    print("Next: uvicorn app:app --port 8000   (restart it if already running, to load the new version)")


if __name__ == "__main__":
    main()
