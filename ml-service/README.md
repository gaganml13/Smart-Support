# SupportIQ ML service

FastAPI service that classifies support tickets and finds similar ones.

| Endpoint | Body | Returns |
|---|---|---|
| `POST /classify` | `{"text": "..."}` | `category`, `confidence` (max class probability), `priority` (low/medium/high/critical), `sentiment` (positive/neutral/negative), `sentiment_score` (VADER compound), `keywords` (top 5 terms behind the prediction), `priority_reasons`, `model_version` |
| `POST /embed` | `{"texts": ["...", "..."]}` (1-256) | `{"model", "dim": 384, "embeddings": [[...], ...]}` (unit length) |
| `POST /similar` | `{"text": "...", "candidates": [{"id": "...", "text": "..."}], "top_k": 3}` | `{"results": [{"id", "score"}]}`, best 3 by cosine similarity |
| `POST /retrain` | `{"corrections": [{"text": "...", "category": "..."}]}` | `accepted`, `version`, `accuracy`, `previous_accuracy`, `n_corrections`, ... |
| `GET /model-history` | | accuracy, date and corrections of every model version, plus recent retrain runs |
| `GET /health` | | `status` ("ok" or "degraded"), what is loaded, model version |
| `GET /model-info` | | registry entry of the loaded model, available versions, embedding model, priority rules |

Interactive docs (try every endpoint in the browser): http://localhost:8000/docs

## 1. Setup (once)

From the repo root in PowerShell:

```powershell
cd ml-service
python -m venv venv
.\venv\Scripts\Activate.ps1
pip install -r requirements.txt
```

If activation fails with "running scripts is disabled on this system", run this once and then activate again:

```powershell
Set-ExecutionPolicy -Scope CurrentUser RemoteSigned
```

Your prompt starts with `(venv)` when the venv is active. Run every command below from `ml-service/` with the venv active.

## 2. Prepare the data

Put the Kaggle CSV (any file name) in `ml-service/data/`, then:

```powershell
python data/prepare_data.py
```

The script finds the text and category columns by name. It also puts a subject/title column in front of the text, keeps only English rows when there is a language column, removes empty and duplicate rows, normalises the labels (`"Billing inquiry"` becomes `billing_inquiry`) and drops categories with fewer than 10 rows. It writes `data/tickets.csv` (`text,category`) and prints the category counts.

If it can't tell which columns to use, it lists them with sample values. Then run it again with the columns named:

```powershell
python data/prepare_data.py --text-col "Ticket Description" --category-col "Ticket Type"
```

Other options: `--file name.csv` (when data/ holds several CSVs), `--subject-col`, `--no-subject`, `--all-languages`, `--min-per-class 5`.

## 3. Train

```powershell
python train.py
```

This prints the classification report, the confusion matrix and the accuracy, then saves:

- `models/model_v<N>.joblib`: the full pipeline (text cleaning, TF-IDF 1-2 grams, LogisticRegression). Each run adds a new version.
- `models/registry.json`: version, accuracy, macro F1, date and classes for every version. `latest` is the one the API loads.
- `data/test_set.csv`: the 20% stratified hold-out, kept to compare retrained models later.

`python train.py --C 2` changes regularisation. Compare runs in `registry.json`.

## Retraining with agent corrections

The backend calls `POST /retrain` every Sunday at 2 AM with the categories agents corrected. `retrain.py`:

1. adds them to `data/corrections.csv` (all corrections so far; the latest one for a text wins),
2. trains on `data/tickets.csv` minus the fixed test set, plus the corrections weighted 2x,
3. evaluates the candidate and the live model on the same `data/test_set.csv`,
4. only if accuracy is strictly higher, saves `model_v<N+1>.joblib`, updates `registry.json` and switches the running API to it. No restart needed.

Backend categories are mapped onto the dataset's labels (for example `billing` to `billing_inquiry`). A category the model has no label for is added once it has 10 corrections. Every attempt, accepted or not, is listed under `runs` in `registry.json`. To run it by hand: `python retrain.py corrections.json` (a running API then needs a restart).

`/retrain` has no authentication: keep the service bound to localhost or a private network. Running `train.py` again creates a new test set, and its model ignores the corrections until the next retrain.

## 4. Run the API

```powershell
uvicorn app:app --port 8000
```

Add `--reload` while editing code. Startup takes about 10 seconds. The first start also downloads `all-MiniLM-L6-v2` (~90 MB) to the Hugging Face cache. Restart the API after training so it loads the new model.

Optional environment variables: `MODEL_VERSION=1` loads an older version, `CORS_ORIGINS` (default `http://localhost:5000,http://127.0.0.1:5000`), `EMBEDDING_MODEL`.

## 5. Test

In a second PowerShell window (`curl` in Windows PowerShell is not real curl, so use `Invoke-RestMethod`):

```powershell
Invoke-RestMethod http://localhost:8000/health

Invoke-RestMethod http://localhost:8000/classify -Method Post -ContentType 'application/json' `
  -Body '{"text":"URGENT: I was charged twice and want a refund immediately!"}'

Invoke-RestMethod http://localhost:8000/similar -Method Post -ContentType 'application/json' `
  -Body '{"text":"I cannot log in","candidates":[{"id":"1","text":"Password reset email never arrives"},{"id":"2","text":"Where is my parcel?"},{"id":"3","text":"Login page shows an error"}]}' |
  ConvertTo-Json -Depth 4

Invoke-RestMethod http://localhost:8000/model-info | ConvertTo-Json -Depth 4
```

From the backend (uses `backend/src/services/mlClient.js`):

```powershell
cd ..\backend
npm run ml -- health
npm run ml -- classify "Our site is down and customers cannot check out"
npm run ml -- similar "can't log in" "password reset not arriving" "where is my parcel" "login error"
```

## How priority is decided

| Priority | When |
|---|---|
| critical | mentions legal / fraud / outage terms (lawyer, lawsuit, fraud, scam, hacked, unauthorized, "site is down", outage), or an urgency term **and** strong negative sentiment |
| high | urgency terms (urgent, asap, immediately, not working, broken, crash, down, refund, charged twice, can't log in, locked out) or strong negative sentiment (VADER compound <= -0.6) |
| low | no urgency signals and positive sentiment, or a feature-request / feedback category |
| medium | everything else |

`priority_reasons` in the response says which rule fired. The term lists are at the top of the priority section in `app.py`.

## Troubleshooting

- **`DLL load failed ... An Application Control policy has blocked this file`**: Windows Smart App Control checks each new `.pyd`/`.dll` the first time it loads. Run the same command again; each blocked file usually passes on the next try once Windows has checked it. This can happen again after `pip install` adds or upgrades packages.
- **Accuracy near random (e.g. ~20% with 5 classes)**: some Kaggle ticket datasets have synthetic text with labels assigned at random, so no model can learn them. Check that the text actually relates to its category.
- **`/classify` returns 503**: no trained model yet. Run steps 2-3 and restart the API.
- **Model saved with a different scikit-learn**: retrain (`python train.py`); requirements.txt pins the version.

## Files

```
ml-service/
  app.py              FastAPI app (loads models once at startup)
  train.py            training + model registry
  retrain.py          retraining with agent corrections
  text_utils.py       text cleaning shared by data prep, training and the API
  data/prepare_data.py
  data/*.csv          your Kaggle file, tickets.csv, test_set.csv (not committed)
  models/             model_v<N>.joblib (not committed) + registry.json
```
