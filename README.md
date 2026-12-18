# Self-Healing Multi-Agent RAG Platform

A document-grounded chat and research application with a FastAPI backend, ChromaDB vector search, and a React frontend.

## Requirements

- Python 3.10 or newer
- Node.js supported by the installed Vite version
- Git

## Run Locally

From the project root, create and activate a Python environment, then install the backend dependencies:

```powershell
python -m venv .venv
.\.venv\Scripts\Activate.ps1
pip install -r requirements.txt
Copy-Item .env.example .env
```

Set `GROQ_API_KEY` in `.env` to enable LLM-generated answers. Keep `.env` private; never commit API keys. `JWT_SECRET` should also be replaced with a unique random value.

Start the backend:

```powershell
python -m uvicorn app.main:app --reload --port 8000
```

In a second terminal, install and start the frontend:

```powershell
cd frontend
npm ci
npm run dev
```

The frontend is served by Vite, and the backend API documentation is available at `http://localhost:8000/docs`.

## Configuration

Application settings are loaded from `.env`. The example file contains placeholders only. Local SQLite databases, ChromaDB data, uploaded documents, logs, Python environments, and frontend build output are excluded from Git.

## Docker

The repository includes Dockerfiles and a Compose configuration. Review and configure secrets and persistent storage for your deployment before using them; do not publish credentials or user documents.