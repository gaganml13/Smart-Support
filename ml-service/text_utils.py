"""Text cleaning shared by data/prepare_data.py, train.py and app.py.

basic_clean  light, still human-readable: decodes HTML, strips tags, collapses whitespace.
             Used for data/tickets.csv and for VADER (which reads punctuation and caps).
normalize    model input: lowercase, URLs/emails/numbers/placeholders removed,
             contractions expanded. It is the TF-IDF vectorizer's preprocessor, so it is
             stored inside the saved model and training and inference always match.
"""
import html
import re

from sklearn.feature_extraction.text import ENGLISH_STOP_WORDS

_HTML_TAG = re.compile(r"<[^>]+>")
_WS = re.compile(r"\s+")
_URL = re.compile(r"https?://\S+|www\.\S+")
_EMAIL = re.compile(r"\b[\w.+-]+@[\w-]+\.[\w.-]+\b")
_PLACEHOLDER = re.compile(r"\{\{[^}]*\}\}|\{[^}]*\}")  # Kaggle templates: {{Order Number}}, {product_purchased}
_NUM = re.compile(r"\b\d+(?:[.,:/-]\d+)*\b")
_NON_ALNUM = re.compile(r"[^a-z0-9\s]")

_CONTRACTIONS = [
    (re.compile(r"\bcan't\b"), "cannot"),
    (re.compile(r"\bwon't\b"), "will not"),
    (re.compile(r"n't\b"), " not"),
    (re.compile(r"'re\b"), " are"),
    (re.compile(r"'m\b"), " am"),
    (re.compile(r"'ve\b"), " have"),
    (re.compile(r"'ll\b"), " will"),
    (re.compile(r"'d\b"), " would"),
]

# sklearn's English stop words minus words that matter for support tickets
# ("not working", "site down", "logged out", "no refund").
KEEP_WORDS = {"not", "no", "nor", "never", "cannot", "nothing", "none", "without",
              "down", "off", "out", "up", "again"}
STOP_WORDS = sorted(ENGLISH_STOP_WORDS - KEEP_WORDS)


def basic_clean(text) -> str:
    if text is None:
        return ""
    text = html.unescape(str(text))
    text = _HTML_TAG.sub(" ", text)
    text = text.replace("’", "'").replace("‘", "'")
    return _WS.sub(" ", text).strip()


def normalize(text) -> str:
    text = basic_clean(text).lower()
    text = _URL.sub(" ", text)
    text = _EMAIL.sub(" ", text)
    text = _PLACEHOLDER.sub(" ", text)
    for pattern, replacement in _CONTRACTIONS:
        text = pattern.sub(replacement, text)
    text = _NUM.sub(" ", text)
    text = _NON_ALNUM.sub(" ", text)
    return _WS.sub(" ", text).strip()
