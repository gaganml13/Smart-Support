"""SupportIQ ML service: category, confidence, priority, sentiment, keywords, embeddings, similarity.

Run from ml-service/ with the venv active:
    uvicorn app:app --port 8000            (add --reload while developing)
Interactive docs: http://localhost:8000/docs

Optional environment variables:
    MODEL_VERSION     load this version from models/registry.json instead of the latest
    EMBEDDING_MODEL   sentence-transformers model (default all-MiniLM-L6-v2)
    CORS_ORIGINS      comma-separated (default http://localhost:5000,http://127.0.0.1:5000)
"""
import json
import logging
import os
import re
import sys
import threading
from contextlib import asynccontextmanager
from pathlib import Path
from typing import Annotated

os.environ.setdefault("HF_HUB_DISABLE_SYMLINKS_WARNING", "1")  # harmless Windows cache warning

import joblib  # noqa: E402
import numpy as np  # noqa: E402
from fastapi import FastAPI, HTTPException  # noqa: E402
from fastapi.middleware.cors import CORSMiddleware  # noqa: E402
from pydantic import BaseModel, Field, StringConstraints  # noqa: E402
from sentence_transformers import SentenceTransformer  # noqa: E402
from vaderSentiment.vaderSentiment import SentimentIntensityAnalyzer  # noqa: E402

ROOT = Path(__file__).resolve().parent
sys.path.insert(0, str(ROOT))  # saved models reference text_utils.normalize
from retrain import RetrainError, retrain  # noqa: E402
from text_utils import basic_clean  # noqa: E402

MODELS_DIR = ROOT / "models"
REGISTRY = MODELS_DIR / "registry.json"
EMBEDDING_MODEL = os.getenv("EMBEDDING_MODEL", "sentence-transformers/all-MiniLM-L6-v2")
CORS_ORIGINS = [o.strip() for o in
                os.getenv("CORS_ORIGINS", "http://localhost:5000,http://127.0.0.1:5000").split(",")
                if o.strip()]

log = logging.getLogger("uvicorn.error")

# Loaded at startup. "model" is (pipeline, registry entry, feature names), swapped in one
# assignment so a request never sees parts of two versions.
ml = {"model": None,
      "embedder": None, "embed_dim": None, "vader": SentimentIntensityAnalyzer()}


retrain_lock = threading.Lock()


# ---------------------------------------------------------------- startup
def set_model(pipeline, entry):
    ml["model"] = (pipeline, entry, pipeline.named_steps["tfidf"].get_feature_names_out())
    log.info("Classifier v%s loaded (accuracy %.3f, %d classes)",
             entry["version"], entry["accuracy"], len(entry["classes"]))


def read_registry() -> dict:
    if not REGISTRY.exists():
        return {"latest": None, "models": []}
    return json.loads(REGISTRY.read_text(encoding="utf-8"))


def load_classifier():
    if not REGISTRY.exists():
        log.warning("No models/registry.json yet. Run: python train.py  (/classify returns 503 until then)")
        return
    try:
        registry = json.loads(REGISTRY.read_text(encoding="utf-8"))
        wanted = os.getenv("MODEL_VERSION")
        version = int(wanted) if wanted else registry.get("latest")
        entry = next((m for m in registry["models"] if m["version"] == version), None)
        if entry is None:
            log.error("Model version %s is not in models/registry.json", version)
            return
        pipeline = joblib.load(MODELS_DIR / entry["file"])["pipeline"]
    except Exception as exc:  # missing/corrupt file, version mismatch...
        log.error("Could not load classifier: %s", exc)
        return
    set_model(pipeline, entry)


def load_embedder():
    try:
        model = SentenceTransformer(EMBEDDING_MODEL, device="cpu")
        ml["embed_dim"] = int(model.encode(["warm up"]).shape[1])  # first call is slow; do it now
        ml["embedder"] = model
        log.info("Embedding model %s loaded (dim %d)", EMBEDDING_MODEL, ml["embed_dim"])
    except Exception as exc:  # e.g. offline on first run, before the model is cached
        log.error("Could not load embedding model %s: %s (/embed and /similar return 503)",
                  EMBEDDING_MODEL, exc)


@asynccontextmanager
async def lifespan(_app: FastAPI):
    load_classifier()
    load_embedder()
    yield


app = FastAPI(title="SupportIQ ML service", version="1.0.0", lifespan=lifespan)
app.add_middleware(CORSMiddleware, allow_origins=CORS_ORIGINS,
                   allow_methods=["GET", "POST"], allow_headers=["*"])


# ---------------------------------------------------------------- priority + sentiment
STRONG_NEGATIVE = -0.6  # VADER compound score at or below this counts as strongly negative

CRITICAL_TERMS = {
    "legal": r"\b(?:legal|lawyers?|lawsuit|attorney|sue|suing)\b",
    "fraud": r"\b(?:fraud\w*|scam\w*|unauthori[sz]ed|hacked|stolen|data breach)\b",
    "outage": r"\b(?:outage|(?:site|website|app|system|service|server|platform|everything)"
              r"\s+(?:is\s+)?(?:completely\s+|totally\s+)?down)\b",
}
HIGH_TERMS = {
    "urgent": r"\b(?:urgent\w*|asap|immediately|emergency|critical)\b",
    "not working": r"\b(?:not\s+working|(?:does|do|is|are|was|were)\s*n[o']?t\s+work\w*"
                   r"|stopped\s+working|broken|crash\w*)\b",
    "down": r"\bdown\b",
    "refund": r"\b(?:refund\w*|charged\s+twice|double[-\s]charged|money\s+back|chargeback)\b",
    "locked out": r"\b(?:cannot|can't|can\s+not|unable\s+to)\s+(?:log\s*in|login|sign\s*in|access)\b"
                  r"|\blocked\s+out\b",
}
LOW_PRIORITY_CATEGORIES = ("feature", "suggestion", "feedback", "praise")
_CRITICAL_RX = {k: re.compile(v) for k, v in CRITICAL_TERMS.items()}
_HIGH_RX = {k: re.compile(v) for k, v in HIGH_TERMS.items()}


def sentiment_of(text: str) -> tuple[str, float]:
    compound = ml["vader"].polarity_scores(text)["compound"]
    label = "positive" if compound >= 0.05 else "negative" if compound <= -0.05 else "neutral"
    return label, round(compound, 4)


def priority_of(text: str, compound: float, category: str) -> tuple[str, list[str]]:
    lower = text.lower()
    critical = [name for name, rx in _CRITICAL_RX.items() if rx.search(lower)]
    high = [name for name, rx in _HIGH_RX.items() if rx.search(lower)]
    strong_negative = compound <= STRONG_NEGATIVE

    reasons = [f"mentions '{name}'" for name in critical + high]
    if strong_negative:
        reasons.append(f"strong negative sentiment ({compound:.2f})")

    if critical or (high and strong_negative):
        return "critical", reasons
    if high or strong_negative:
        return "high", reasons
    if compound >= 0.05:
        return "low", ["no urgency signals", f"positive sentiment ({compound:.2f})"]
    if any(word in category for word in LOW_PRIORITY_CATEGORIES):
        return "low", ["no urgency signals", f"category '{category}'"]
    if compound <= -0.05:
        return "medium", ["no urgency signals", f"mild negative sentiment ({compound:.2f})"]
    return "medium", ["no urgency signals"]


# ---------------------------------------------------------------- keywords
def top_keywords(pipeline, names, x_row, class_idx: int, k: int = 5) -> list[str]:
    """Terms that pushed the prediction most: TF-IDF value x the class's coefficient."""
    coef = pipeline.named_steps["clf"].coef_
    if coef.shape[0] == 1:  # binary model keeps one row, for classes_[1]
        weights = coef[0] if class_idx == 1 else -coef[0]
    else:
        weights = coef[class_idx]

    cols, values = x_row.indices, x_row.data
    contrib = values * weights[cols]

    keywords, seen_words = [], set()
    for i in np.argsort(-contrib):
        if contrib[i] <= 0 or len(keywords) == k:
            break
        term = str(names[cols[i]])
        words = set(term.split())
        if words <= seen_words:  # skip "refund" after "want refund" was already picked
            continue
        keywords.append(term)
        seen_words |= words
    return keywords


# ---------------------------------------------------------------- schemas
Text = Annotated[str, StringConstraints(strip_whitespace=True, min_length=1, max_length=50_000)]
AnyText = Annotated[str, StringConstraints(max_length=50_000)]


class ClassifyIn(BaseModel):
    text: Text


class ClassifyOut(BaseModel):
    category: str
    confidence: float
    priority: str
    sentiment: str
    sentiment_score: float
    keywords: list[str]
    priority_reasons: list[str]
    model_version: int


class EmbedIn(BaseModel):
    texts: list[AnyText] = Field(min_length=1, max_length=256)


class Correction(BaseModel):
    text: Text
    category: Annotated[str, StringConstraints(strip_whitespace=True, min_length=1, max_length=100)]


class RetrainIn(BaseModel):
    corrections: list[Correction] = Field(min_length=1, max_length=100_000)


class Candidate(BaseModel):
    id: str | int
    text: AnyText


class SimilarIn(BaseModel):
    text: Text
    candidates: list[Candidate] = Field(max_length=1000)
    top_k: int = Field(3, ge=1, le=20)


def require(name: str, hint: str):
    if ml[name] is None:
        raise HTTPException(status_code=503, detail=hint)
    return ml[name]


# ---------------------------------------------------------------- endpoints
@app.post("/classify", response_model=ClassifyOut)
def classify(body: ClassifyIn):
    pipeline, entry, names = require("model", "No trained model loaded. Run python data/prepare_data.py "
                                              "and python train.py, then restart the service.")
    x = pipeline.named_steps["tfidf"].transform([body.text])
    proba = pipeline.named_steps["clf"].predict_proba(x)[0]
    idx = int(np.argmax(proba))
    category = str(pipeline.classes_[idx])

    clean = basic_clean(body.text)
    sentiment, compound = sentiment_of(clean)
    priority, reasons = priority_of(clean, compound, category)

    return ClassifyOut(
        category=category,
        confidence=round(float(proba[idx]), 4),
        priority=priority,
        sentiment=sentiment,
        sentiment_score=compound,
        keywords=top_keywords(pipeline, names, x.tocsr(), idx),  # one row, so .indices/.data are that row's terms
        priority_reasons=reasons,
        model_version=entry["version"],
    )


@app.post("/retrain")
def retrain_model(body: RetrainIn):
    """Retrain with corrections; the new model goes live (no restart) only if it is more accurate."""
    if not retrain_lock.acquire(blocking=False):
        raise HTTPException(status_code=409, detail="A retrain is already running")
    try:
        pipeline, entry, _ = require("model", "No trained model loaded; train one with train.py first.")
        result, new_pipeline, new_entry = retrain([c.model_dump() for c in body.corrections], pipeline, entry)
        if new_pipeline is not None:
            set_model(new_pipeline, new_entry)
    except RetrainError as exc:
        raise HTTPException(status_code=422, detail=str(exc)) from exc
    finally:
        retrain_lock.release()
    log.info("Retrain %s: accuracy %.4f vs %.4f, %d corrections, live v%s",
             "accepted" if result["accepted"] else "rejected", result["accuracy"],
             result["previous_accuracy"], result["n_corrections"], result["version"])
    return result


@app.get("/model-history")
def model_history():
    registry = read_registry()
    fields = ("version", "accuracy", "macro_f1", "date", "n_train", "n_test")
    return {
        "current_version": ml["model"][1]["version"] if ml["model"] else None,
        "versions": [{**{k: m.get(k) for k in fields}, "n_corrections": m.get("n_corrections", 0)}
                     for m in registry["models"]],
        "runs": registry.get("runs", [])[-20:],
    }


@app.post("/embed")
def embed(body: EmbedIn):
    model = require("embedder", f"Embedding model {EMBEDDING_MODEL} is not loaded; see service logs.")
    vectors = model.encode(body.texts, batch_size=32, normalize_embeddings=True, convert_to_numpy=True)
    return {"model": EMBEDDING_MODEL, "dim": int(vectors.shape[1]), "embeddings": vectors.tolist()}


@app.post("/similar")
def similar(body: SimilarIn):
    model = require("embedder", f"Embedding model {EMBEDDING_MODEL} is not loaded; see service logs.")
    if not body.candidates:
        return {"results": []}
    texts = [body.text] + [c.text for c in body.candidates]
    vectors = model.encode(texts, batch_size=32, normalize_embeddings=True, convert_to_numpy=True)
    scores = vectors[1:] @ vectors[0]  # cosine similarity (vectors are unit length)
    best = np.argsort(-scores)[:body.top_k]
    return {"results": [{"id": body.candidates[i].id, "score": round(float(scores[i]), 4)} for i in best]}


@app.get("/health")
def health():
    classifier_ok = ml["model"] is not None
    embedder_ok = ml["embedder"] is not None
    return {
        "status": "ok" if classifier_ok and embedder_ok else "degraded",
        "classifier_loaded": classifier_ok,
        "embedder_loaded": embedder_ok,
        "model_version": ml["model"][1]["version"] if classifier_ok else None,
    }


@app.get("/model-info")
def model_info():
    versions = [m["version"] for m in read_registry()["models"]]
    return {
        "classifier": ml["model"][1] if ml["model"] else None,
        "available_versions": versions,
        "embedding_model": {"name": EMBEDDING_MODEL, "dim": ml["embed_dim"],
                            "loaded": ml["embedder"] is not None},
        "priority_rules": {"strong_negative_threshold": STRONG_NEGATIVE,
                           "critical_terms": list(CRITICAL_TERMS), "high_terms": list(HIGH_TERMS)},
    }


if __name__ == "__main__":
    import uvicorn
    uvicorn.run("app:app", host="127.0.0.1", port=int(os.getenv("PORT", "8000")))
