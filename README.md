# Guest Book

Offline-first hackathon prototype for Hack-Nation x World Bank "Small AI for Development" challenge 4c: Tourism.

Guest Book helps Noor, a small farm tour operator, understand tourist enquiries, extract booking details, and approve fixed-template replies in the tourist's language.

## Project structure

- `frontend/` - React app powered by Vite
- `backend/` - FastAPI backend service

## Quick start

### Frontend

```bash
cd frontend
npm install
npm run dev
```

### Backend

```bash
cd backend
python -m venv .venv
source .venv/bin/activate  # On Windows: .venv\Scripts\activate
pip install -r requirements.txt
uvicorn main:app --reload
```

The backend exposes:

- `GET /health`
- `GET /api/config`
- `POST /api/analyze`
- `GET /api/demo-messages`
- `POST /api/reviews/analyze`

Example:

```bash
curl -X POST http://127.0.0.1:8000/api/analyze \
  -H 'Content-Type: application/json' \
  -d '{"text":"Hi Noor, can we book a coffee farm tour tomorrow for 3 people?"}'
```

The frontend input screen should send the pasted tourist message as `text`. The response includes:

- `summaryForNoor` for the booking card
- `slots.date`, `slots.groupSize`, and `slots.specialNeeds`
- `uncertainFields` for highlighted fields
- `status`, where `needs_person` means show "Not sure, ask a person"
- `draft`, which is `null` unless it is safe to show a fixed-template reply

The optional feedback screen can send guest review text to `/api/reviews/analyze`:

```bash
curl -X POST http://127.0.0.1:8000/api/reviews/analyze \
  -H 'Content-Type: application/json' \
  -d '{"reviews":["The coffee tasting was amazing but it was hard to find the farm.","Noor was kind and the tour felt authentic."]}'
```

Run backend checks with:

```bash
python -m unittest backend.test_api
```

## Deploy

This repo includes `render.yaml` for a single public Render web service. Render builds the React frontend, then FastAPI serves both the API and the built frontend from one URL.

Use the Render Blueprint flow from GitHub, or configure a Render Web Service with:

```bash
pip install -r backend/requirements.txt && cd frontend && npm install && npm run build
```

Start command:

```bash
cd backend && uvicorn main:app --host 0.0.0.0 --port $PORT
```

## Notes

The first backend version is deterministic and offline-safe: no external AI API, fixed templates only, human approval required, and low-confidence messages return `status: "needs_person"` with no draft.
