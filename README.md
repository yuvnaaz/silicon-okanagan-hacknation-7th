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
- `POST /api/analyze`

Example:

```bash
curl -X POST http://127.0.0.1:8000/api/analyze \
  -H 'Content-Type: application/json' \
  -d '{"text":"Hi Noor, can we book a coffee farm tour tomorrow for 3 people?"}'
```

## Notes

The first backend version is deterministic and offline-safe: no external AI API, fixed templates only, human approval required, and low-confidence messages return `status: "needs_person"` with no draft.
