# Project CRIB

Lean, barcode-based tool-crib inventory tracking for trades companies. Technicians check tools in and out via mobile barcode scan; overdue checkouts (48+ hours) trigger SMS nudges through a secure cron API—no Celery or Redis required.

## Stack

| Layer    | Tech                                              |
| -------- | ------------------------------------------------- |
| Backend  | Flask, SQLAlchemy, SQLite (local) / Postgres / MySQL |
| Frontend | React, Vite, Tailwind CSS, `html5-qrcode`         |
| SMS      | Twilio (optional mock mode)                       |

## Quick start

The app UI is **http://localhost:5173/** (Vite). Port 5000 is the JSON API only — opening it in a browser will redirect you to 5173 in development.

Run **both** processes, then open the Vite URL.

### Backend

```bash
cd backend
python -m venv .venv
.venv\Scripts\activate          # Windows
# source .venv/bin/activate     # macOS/Linux
pip install -r requirements.txt
copy .env.example .env          # optional
python app.py
```

API runs at `http://127.0.0.1:5000`.

### Frontend

```bash
cd frontend
npm install
npm run dev
```

Open **http://localhost:5173/** in the browser. Vite proxies `/api` to Flask on port 5000.

## Demo data

On first run the API seeds three tools (`CRIB-001` … `CRIB-003`) and two technicians.

## 48-hour nudge (cron)

Schedule an HTTP `POST` to `/api/v1/cron/nudge` with header:

```
X-Cron-Token: <value from CRON_TOKEN in .env>
```

The endpoint finds open checkouts older than `NUDGE_HOURS` (default 48) that have not been nudged yet and sends SMS (or `[MOCK SMS SENT]` in the terminal when Twilio env vars are missing).

**Example (local):**

```bash
curl -X POST http://127.0.0.1:5000/api/v1/cron/nudge -H "X-Cron-Token: dev-cron-token-change-me"
```

Use GitHub Actions, cron, or any external scheduler—no background worker process in the repo.

## Time-travel testing

`POST /api/v1/test/simulate-overdue` creates a checkout timestamped 50 hours ago (development only). The UI **Developer tools** panel exposes this plus a one-click cron trigger.

```bash
curl -X POST http://127.0.0.1:5000/api/v1/test/simulate-overdue -H "Content-Type: application/json" -d "{\"barcode\":\"CRIB-001\"}"
```

Then run the cron nudge and watch the Flask console for `[MOCK SMS SENT]`.

## API overview

| Method | Path                          | Description                    |
| ------ | ----------------------------- | ------------------------------ |
| GET    | `/api/v1/health`              | Health + Twilio configured     |
| GET    | `/api/v1/tools`               | List tools                     |
| GET    | `/api/v1/tools/<barcode>`     | Tool by barcode                |
| POST   | `/api/v1/checkout`            | Check out (`barcode`, `technician_id`) |
| POST   | `/api/v1/return`              | Return (`barcode`)             |
| POST   | `/api/v1/transfer`            | Transfer to another technician |
| POST   | `/api/v1/cron/nudge`          | Send overdue SMS (token header) |
| POST   | `/api/v1/test/simulate-overdue` | Dev: fake overdue checkout   |

## Repository layout

```
├── backend/
│   ├── app.py
│   ├── config.py
│   ├── models.py
│   ├── requirements.txt
│   └── services/sms.py
└── frontend/
    ├── src/
    └── package.json
```

## Production notes

- Set `FLASK_ENV=production` to disable the simulate-overdue route.
- Use a real `DATABASE_URL` and strong `SECRET_KEY` / `CRON_TOKEN`.
- Configure Twilio variables for live SMS.
