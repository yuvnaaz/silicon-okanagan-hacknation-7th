# Hacknation Project

This repository contains a simple full-stack project scaffold for a hackathon app.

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

The backend exposes a health endpoint at `/health`.

## Notes

This is a starter scaffold intended to be extended for your Hacknation project.
