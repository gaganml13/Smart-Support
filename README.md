# SupportIQ

AI-assisted customer support desk. Tickets arrive by email or a public feedback form, a model classifies and prioritises them, drafts a reply, and routes them to auto-reply, agent approval or escalation. Leads and managers get spike alerts, analytics and scheduled PDF reports. Agent corrections feed weekly retraining.

## Architecture

```mermaid
flowchart LR
  C[Customer] -->|email| MB[(Support mailbox)]
  C -->|/feedback form| FE
  A[Agents, leads, managers] --> FE[Frontend<br/>React + Vite, nginx]
  FE -->|/api| BE[Backend API<br/>Node + Express]
  MB -->|IMAP poll| BE
  BE -->|SMTP replies, alerts, reports| MB
  BE --> DB[(MongoDB)]
  BE -->|classify, embed, similar, retrain| ML[ML service<br/>FastAPI + scikit-learn]
  BE -.->|optional reply rewrite| LLM[Gemini or Groq]
  ML --> FS[(models/ and data/)]
```

Ticket pipeline: classify → find similar resolved tickets → draft a reply from the knowledge base → route by confidence and priority. If the ML service is down, tickets still arrive and go to a human.

| Scheduled job (backend) | When | What it does |
|---|---|---|
| Email reader | every 2 minutes | turns new mail into tickets |
| Spike detector | every 15 minutes | clusters similar tickets and raises alerts |
| Reports | Mondays 09:00, 1st of the month 09:00 | builds a PDF and emails managers |
| Retraining | Sundays 02:00 | retrains with agent corrections; keeps the new model only if it is more accurate |

## Screenshots

All screenshots use demo seed data.

| Inbox | Ticket detail |
|---|---|
| ![Inbox](docs/screenshots/inbox.png) | ![Ticket detail](docs/screenshots/ticket.png) |

| Approval queue | Escalated |
|---|---|
| ![Approval queue](docs/screenshots/approvals.png) | ![Escalated](docs/screenshots/escalated.png) |

| Spike alerts | Analytics |
|---|---|
| ![Alerts](docs/screenshots/alerts.png) | ![Analytics](docs/screenshots/analytics.png) |

| Reports | Public feedback form (mobile) |
|---|---|
| ![Reports](docs/screenshots/reports.png) | <img src="docs/screenshots/feedback-mobile.png" alt="Feedback form on a phone" width="260"> |

## Run with Docker

You need Docker with Compose v2.24 or newer.

```bash
cp .env.example .env                 # set JWT_SECRET
docker compose up -d --build         # first build downloads PyTorch; allow several minutes
```

Open http://localhost:8080 (the feedback form is at `/feedback`). On an empty database, create the first manager at `/register`.

**Demo data for a reviewer** (this wipes users, teams, tickets, alerts and reports; roles, settings and the knowledge base stay):

```bash
docker compose exec -e SEED_PASSWORD='choose-a-password' backend npm run seed:demo -- --yes
```

Creates 5 staff accounts (password = `SEED_PASSWORD`), about 700 tickets over the last 10 weeks, one past spike, and weekly/monthly reports with PDFs:

| Login | Role | Team |
|---|---|---|
| `morgan.hale@supportiq.local` | Manager | leads Technical, Accounts, General |
| `marcus.reid@supportiq.local` | Team Lead | leads Billing |
| `priya.nair@supportiq.local` | Agent | Billing |
| `kenji.tanaka@supportiq.local` | Agent | Technical |
| `amara.okafor@supportiq.local` | Agent | Accounts |

With the ML service running, ticket text goes through the real classifier. `--tickets 600..800`, `--no-ml` and `--no-reports` are optional. `npm run seed` still creates a minimal agent/lead/manager set.

**Live demo.** With backend (and ML service) running: `npm run demo:live` sends 6 scripted queries 10 s apart and prints where each ticket was routed (add `-- --enable-auto-reply` to switch auto-reply on for billing/account/shipping). The feedback form allows 5 submissions per 15 minutes per IP, so set `FEEDBACK_RATE_LIMIT=20` in `backend/.env` first.

## Teams, roles and settings

- **Teams** (Billing, Technical, Accounts, General as fallback) each handle some ML categories. After classification the ticket gets that team, and review or escalated tickets are assigned to the active member with the fewest open tickets. Escalations email the assignee; critical ones also email the team's leads and managers; spike alerts go to the matching team's leads.
- **Roles** are sets of permissions (`tickets.view_all`, `tickets.view_team`, `tickets.reply`, `tickets.approve`, `tickets.assign`, `alerts.manage`, `analytics.view`, `reports.view`, `settings.manage`, `users.manage`). Built-in: Admin, Manager, Team Lead, Agent, Viewer. Custom roles are created in Settings → Roles. Without `tickets.view_all`, users see only their teams' tickets and tickets assigned to them. Old `agent`/`lead`/`manager` users migrate automatically.
- **Settings** has tabs Profile, Team & Users, Teams, Roles, Automation (thresholds, auto-reply per category, spike threshold, SLA hours; `.env` values are the defaults) and Knowledge base (stored in MongoDB; `backend/data` JSON is imported once). Tabs show only with the needed permission.

**Train the classifier.** No model or dataset is included. Put a labelled support-ticket CSV in `ml-service/data/`, then:

```bash
docker compose exec ml-service python data/prepare_data.py
docker compose exec ml-service python train.py
docker compose restart ml-service
```

Column detection and options are described in [ml-service/README.md](ml-service/README.md).

**Email, LLM and thresholds (optional):** copy `backend/.env.example` to `backend/.env` and fill in what you need. Values set in `docker-compose.yml` take precedence.

## Accounts and sign-in

- The first account created on an empty database becomes **Manager**.
- After that, sign-up needs a pending invite (Settings → Team & Users, needs `users.manage`; pick role and team; the link lasts 7 days) or an email domain listed in `ALLOWED_EMAIL_DOMAINS` (joins as Agent). Password sign-up for an invited address must use the invitation link.
- Invitations are emailed when SMTP is configured; the Team page also shows the link so it can be shared by hand. Links start with `DASHBOARD_URL` (`APP_URL` under Docker).

**Google sign-in (optional):**

1. In the [Google Cloud console](https://console.cloud.google.com/), create or pick a project.
2. Under **Google Auth Platform**, fill in **Branding** (app name, support email) and **Audience**. While an External app is in Testing, add each Google account you will use as a test user.
3. **Clients → Create client → Web application**. Add the **Authorized JavaScript origins** you use: `http://localhost`, `http://localhost:5173`, `http://localhost:8080`, and your https address in production. No redirect URI or client secret is needed.
4. Put the client ID in `backend/.env` as `GOOGLE_CLIENT_ID` and in `frontend/.env` as `VITE_GOOGLE_CLIENT_ID` (Docker: only `GOOGLE_CLIENT_ID` in the root `.env`, then rebuild). Restart both.

## Run without Docker

Requirements: Node 20.19+ (developed on 24), Python 3.11, MongoDB.

```bash
# 1. ML service (http://localhost:8000)
cd ml-service
python -m venv venv
venv/Scripts/activate                # macOS/Linux: source venv/bin/activate
pip install -r requirements.txt
python data/prepare_data.py          # needs your CSV in data/
python train.py
uvicorn app:app --port 8000

# 2. Backend (http://localhost:5000)
cd backend
cp .env.example .env                 # set MONGO_URI, JWT_SECRET, SEED_PASSWORD
npm install
npm run seed                         # optional demo data; wipes users and tickets
npm run dev

# 3. Frontend (http://localhost:5173, proxies /api to the backend)
cd frontend
cp .env.example .env                 # set VITE_GOOGLE_CLIENT_ID for Google sign-in
npm install
npm run dev
```

## API

All routes are under `/api`. Except for health, feedback and auth, they need `Authorization: Bearer <token>`.

| Area | Routes | Access |
|---|---|---|
| Health | `GET /health` | public |
| Auth | `GET /auth/setup-status`; `POST /auth/register`, `/auth/login`, `/auth/google`, `/auth/refresh`, `/auth/logout` | public; sign-up rules above |
| Team | `GET /users`; `GET`, `POST /invites`; `DELETE /invites/:id`; `PATCH /users/:id`; roles `GET/POST/PATCH/DELETE /roles` | `users.manage` |
| Settings | `GET/PATCH /settings`, `POST /settings/reset`; `/kb`; `POST/PATCH /teams` | `settings.manage` |
| Me | `GET/PATCH /me`, `POST /me/password` | any signed-in user |
| Feedback | `POST /feedback` | public, rate limited |
| Tickets | `GET /tickets`, `/tickets/summary`, `/tickets/sla-risk`, `/tickets/queue-counts`, `/tickets/:id`; `PATCH /tickets/:id`; `POST /tickets/:id/{approve,reject,escalate,reply,correct-category}` | `tickets.view_*` to read; `tickets.reply`, `.approve`, `.assign` to act |
| Alerts | `GET /alerts`, `/alerts/:id`, `/alerts/:id/timeline` | any signed-in user |
| | `PATCH /alerts/:id`, `POST /alerts/:id/bulk-reply` | `alerts.manage` |
| Analytics and reports | `GET /analytics`, `GET /reports`, `GET /reports/:id/download`, `POST /reports/generate` | `analytics.view` / `reports.view` |
| Model | `GET /ml/model-history` | `analytics.view` |

### Errors

Every backend error has the same shape:

```json
{ "error": { "code": "BAD_REQUEST", "message": "Validation failed", "details": { "email": "A valid email is required" } } }
```

`details` appears for validation errors. Codes: `BAD_REQUEST` (400), `UNAUTHORIZED` (401), `FORBIDDEN` (403), `NOT_FOUND` (404), `CONFLICT` (409), `PAYLOAD_TOO_LARGE` (413), `RATE_LIMITED` (429), `UPSTREAM_ERROR` (502), `SERVICE_UNAVAILABLE` (503), `INTERNAL_ERROR` (other 5xx). The ML service is internal and uses FastAPI's `{ "detail": ... }`.

### Rate limiting

`POST /feedback` allows 5 submissions per IP per 15 minutes (`FEEDBACK_RATE_LIMIT`, `FEEDBACK_RATE_WINDOW_MINUTES`). Behind a reverse proxy set `TRUST_PROXY` to the number of proxies, or all users share one limit. `/auth/login` and `/auth/google` allow 10 failed attempts, and `/auth/register` 10 attempts, per IP per 15 minutes (`AUTH_RATE_LIMIT`, `AUTH_RATE_WINDOW_MINUTES`). Counts are kept in memory per backend process.

## Before exposing it to a network

The compose file only listens on `127.0.0.1`. Before changing that:

- Create the first manager account before anyone else can reach the app.
- Password sign-up does not verify email ownership: anyone can register an unused address in `ALLOWED_EMAIL_DOMAINS` and read all tickets. Leave it empty and use invites if that matters. Never list public providers such as gmail.com.
- The ML service's `/retrain` has no authentication; keep it unpublished.
- Serve over https and set `COOKIE_SECURE=true` and `APP_URL`.

## Project layout

```
backend/      Express API, scheduled jobs, MongoDB models
frontend/     React app (see frontend/README.md)
ml-service/   FastAPI classifier, embeddings, retraining
docs/         screenshots
design/       UI mockups
```
