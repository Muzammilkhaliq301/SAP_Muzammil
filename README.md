# web_application

SAP website clone with a FastAPI + Supabase backend foundation.

## Projects

- `sap-website-clone-all-pages/` — Next.js frontend. Runs on `http://localhost:3000`.
- `backend/` — FastAPI service. Runs on `http://localhost:8000`.
- `supabase/` — SQL migrations and seed data for the Supabase database.

## Quick start

### Frontend

```powershell
cd sap-website-clone-all-pages
npm install
npm run dev -- --hostname 0.0.0.0
```

### Backend

```powershell
cd backend
py -m venv .venv
.\.venv\Scripts\python -m pip install -r requirements.txt
copy .env.example .env
.\.venv\Scripts\uvicorn app.main:app --reload --host 0.0.0.0 --port 8000
```

API docs are at `http://localhost:8000/docs`.

See `backend/README.md` for environment variables, endpoints, and tests.
