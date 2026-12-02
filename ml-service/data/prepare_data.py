"""Turn a Kaggle support-ticket CSV into data/tickets.csv with columns: text, category.

Run from ml-service/ with the venv active:
    python data/prepare_data.py                          auto-detect the CSV and its columns
    python data/prepare_data.py --file my_tickets.csv    pick one CSV when data/ holds several
    python data/prepare_data.py --text-col "Ticket Description" --category-col "Ticket Type"

If a subject/title column exists it is put in front of the text ("subject. body"),
like the backend's email tickets. --no-subject turns that off.
If a language column exists, only English rows are kept. --all-languages turns that off.
"""
import argparse
import re
import sys
from pathlib import Path

import pandas as pd

DATA_DIR = Path(__file__).resolve().parent
sys.path.insert(0, str(DATA_DIR.parent))
from text_utils import basic_clean  # noqa: E402

OUTPUT = DATA_DIR / "tickets.csv"
GENERATED = {"tickets.csv", "test_set.csv"}

# Known column names, best match first (compared lowercase, with _ and - as spaces)
TEXT_NAMES = [
    "text", "body", "ticket description", "description", "message", "customer message",
    "content", "instruction", "query", "utterance", "complaint", "consumer complaint narrative",
    "narrative", "issue description", "issue", "request", "conversation", "document",
]
CATEGORY_NAMES = [
    "category", "label", "class", "ticket type", "topic", "queue", "department",
    "intent", "issue type", "type", "product", "tag", "tags",
]
SUBJECT_NAMES = ["subject", "ticket subject", "title", "summary"]
LANGUAGE_NAMES = ["language", "lang"]
ENGLISH = {"en", "eng", "english"}


def key(name) -> str:
    return re.sub(r"[_\-\s]+", " ", str(name)).strip().lower()


def find_named(df, names, exclude=()):
    """Columns whose name is in `names`, best-ranked first."""
    found = [(names.index(key(c)), c) for c in df.columns if key(c) in names and c not in exclude]
    return [c for _, c in sorted(found)]


def is_texty(s: pd.Series) -> bool:
    return not pd.api.types.is_numeric_dtype(s) and not pd.api.types.is_bool_dtype(s)


def mean_len(s: pd.Series) -> float:
    s = s.dropna().astype(str)
    return float(s.str.len().mean()) if len(s) else 0.0


def detect_text(df):
    """Return (column, sure). sure=False means it was a guess."""
    named = [c for c in find_named(df, TEXT_NAMES) if is_texty(df[c]) and mean_len(df[c]) >= 15]
    if named:
        return named[0], True
    # Fallback: the longest, mostly-unique free-text column
    options = [c for c in df.columns if is_texty(df[c]) and mean_len(df[c]) >= 30
               and df[c].nunique() > 0.5 * df[c].notna().sum()]
    if not options:
        return None, False
    return max(options, key=lambda c: mean_len(df[c])), False


def detect_category(df, text_col):
    """Return (column, sure, alternatives)."""
    def label_like(c):
        n = df[c].nunique()
        return 2 <= n <= 100 and mean_len(df[c]) < 60

    named = [c for c in find_named(df, CATEGORY_NAMES, exclude={text_col}) if label_like(c)]
    if named:
        return named[0], True, named[1:]
    options = [c for c in df.columns if c != text_col and is_texty(df[c]) and label_like(c)
               and key(c) not in SUBJECT_NAMES + LANGUAGE_NAMES]
    if len(options) == 1:
        return options[0], False, []
    return None, False, options


def describe_columns(df):
    print("\nColumns in the file:")
    for c in df.columns:
        sample = str(df[c].dropna().iloc[0])[:60] if df[c].notna().any() else ""
        print(f"  - {c!r:32} {df[c].nunique():>7} unique   e.g. {sample!r}")


def read_csv(path: Path) -> pd.DataFrame:
    for enc in ("utf-8", "utf-8-sig", "latin-1"):
        try:
            df = pd.read_csv(path, encoding=enc, low_memory=False)
            if df.shape[1] == 1:  # maybe ; or tab separated
                df = pd.read_csv(path, encoding=enc, sep=None, engine="python")
            return df
        except UnicodeDecodeError:
            continue
    sys.exit(f"Could not read {path.name}: unknown text encoding")


def pick_file(name):
    if name:
        path = Path(name)
        path = path if path.is_absolute() else DATA_DIR / path
        if not path.exists():
            sys.exit(f"File not found: {path}")
        return path
    csvs = sorted(p for p in DATA_DIR.glob("*.csv") if p.name not in GENERATED)
    if not csvs:
        sys.exit(f"No CSV found. Put your Kaggle CSV in {DATA_DIR} and run again.")
    if len(csvs) > 1:
        names = "\n  ".join(p.name for p in csvs)
        sys.exit(f"Several CSVs in data/, choose one with --file:\n  {names}")
    return csvs[0]


def confirm(question) -> bool:
    if not sys.stdin.isatty():
        return False
    try:
        return input(f"{question} [y/N] ").strip().lower() in {"y", "yes"}
    except EOFError:  # no keyboard (e.g. Windows NUL stdin reports isatty() = True)
        print()
        return False


def main():
    ap = argparse.ArgumentParser(description=__doc__, formatter_class=argparse.RawDescriptionHelpFormatter)
    ap.add_argument("--file", help="CSV file name in data/ (or a full path)")
    ap.add_argument("--text-col", help="column holding the ticket text")
    ap.add_argument("--category-col", help="column holding the category label")
    ap.add_argument("--subject-col", help="optional subject/title column to put in front of the text")
    ap.add_argument("--no-subject", action="store_true", help="do not add a subject column")
    ap.add_argument("--all-languages", action="store_true", help="keep non-English rows")
    ap.add_argument("--min-per-class", type=int, default=10, help="drop categories with fewer rows (default 10)")
    args = ap.parse_args()

    path = pick_file(args.file)
    df = read_csv(path)
    print(f"Read {path.name}: {len(df):,} rows, {df.shape[1]} columns")

    for flag in ("text_col", "category_col", "subject_col"):
        col = getattr(args, flag)
        if col and col not in df.columns:
            describe_columns(df)
            sys.exit(f"\nColumn {col!r} (--{flag.replace('_', '-')}) is not in the file.")

    # --- Detect columns; stop and ask if unsure ---
    text_col, text_sure = (args.text_col, True) if args.text_col else detect_text(df)
    if text_col is None:
        describe_columns(df)
        sys.exit('\nCould not find the ticket text column. Run again with --text-col "<column>"')

    alternatives = []
    if args.category_col:
        cat_col, cat_sure = args.category_col, True
    else:
        cat_col, cat_sure, alternatives = detect_category(df, text_col)
    if cat_col is None:
        describe_columns(df)
        hint = f" Candidates: {', '.join(map(repr, alternatives))}." if alternatives else ""
        sys.exit(f'\nCould not tell which column is the category.{hint} '
                 f'Run again with --category-col "<column>"')

    print(f"Text column:     {text_col!r}{'' if text_sure else '  (guessed)'}")
    print(f"Category column: {cat_col!r}{'' if cat_sure else '  (guessed)'} "
          f"- {df[cat_col].nunique()} values")
    if alternatives:
        others = ", ".join(f"{c!r} ({df[c].nunique()} values)" for c in alternatives)
        print(f"  Other possible label columns: {others}. Use --category-col to switch.")

    if not (text_sure and cat_sure):
        describe_columns(df)
        if not confirm("\nUse the guessed columns above?"):
            sys.exit('\nRun again with --text-col "<column>" --category-col "<column>"')

    subject_col = None
    if not args.no_subject:
        subject_col = args.subject_col or next(
            (c for c in find_named(df, SUBJECT_NAMES, exclude={text_col, cat_col}) if is_texty(df[c])), None)
        if subject_col:
            print(f"Subject column:  {subject_col!r} (put in front of the text; --no-subject to skip)")

    # --- English only, when the file says which language each row is ---
    lang_col = next(iter(find_named(df, LANGUAGE_NAMES, exclude={text_col, cat_col})), None)
    if lang_col and not args.all_languages:
        lang = df[lang_col].astype(str).str.strip().str.lower()
        if lang.isin(ENGLISH).any():
            keep = lang.isin(ENGLISH) | df[lang_col].isna()  # rows with no language stay
            print(f"Language column: {lang_col!r} - keeping {keep.sum():,} English/unlabelled rows "
                  f"of {len(df):,} (--all-languages to keep all)")
            df = df[keep]

    # --- Build and clean ---
    text = df[text_col].fillna("").astype(str)
    if subject_col:
        subject = df[subject_col].fillna("").astype(str).str.strip()
        text = (subject + ". " + text).where(subject != "", text)

    out = pd.DataFrame({"text": text.map(basic_clean), "category": df[cat_col]})
    n0 = len(out)
    out = out.dropna(subset=["category"])
    out["category"] = (out["category"].astype(str).str.strip().str.lower()
                       .str.replace(r"[^a-z0-9]+", "_", regex=True).str.strip("_"))
    out = out[(out["category"] != "") & (out["category"] != "nan") & (out["text"].str.len() >= 10)]
    n_valid = len(out)
    out = out.drop_duplicates(subset="text")
    n_dupes = n_valid - len(out)

    counts = out["category"].value_counts()
    rare = counts[counts < args.min_per_class]
    if len(rare):
        print(f"Dropping {len(rare)} categories with < {args.min_per_class} rows: {', '.join(rare.index)}")
        out = out[~out["category"].isin(rare.index)]

    if out["category"].nunique() < 2:
        sys.exit("Fewer than 2 categories left after cleaning; check --category-col.")

    out = out.sample(frac=1, random_state=42).reset_index(drop=True)
    out.to_csv(OUTPUT, index=False)

    print(f"\nRows: {n0:,} read -> {n_valid:,} with text+label -> {n_dupes:,} duplicates removed "
          f"-> {len(out):,} saved")
    print("\nCategory counts:")
    print(out["category"].value_counts().to_string())
    print(f"\nSaved {OUTPUT}")
    print("Next: python train.py")


if __name__ == "__main__":
    main()
