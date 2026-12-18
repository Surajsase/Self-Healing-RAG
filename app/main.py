import os
from fastapi import FastAPI
from fastapi.middleware.cors import CORSMiddleware

from app.core.config import settings
from app.core.logging import setup_logging, logger
from app.core.database import engine, Base
from app.core.exceptions import register_exception_handlers

# Import API routers
from app.api.v1.auth import router as auth_router
from app.api.v1.workspaces import router as workspaces_router
from app.api.v1.documents import router as documents_router
from app.api.v1.chats import router as chats_router
from app.api.v1.study import router as study_router
from app.api.v1.tutor import router as tutor_router
from app.api.v1.chapters import router as chapters_router

# Setup Logging
setup_logging()

# Initialize DB tables (SQLite database creation on startup if not exists)
logger.info("Initializing SQLite database tables...")
Base.metadata.create_all(bind=engine)
logger.info("Database tables initialized successfully.")

app = FastAPI(
    title=settings.PROJECT_NAME,
    openapi_url=f"{settings.API_V1_STR}/openapi.json",
    docs_url="/docs",
    redoc_url="/redoc"
)

# CORS middleware
app.add_middleware(
    CORSMiddleware,
    allow_origins=["*"],
    allow_credentials=True,
    allow_methods=["*"],
    allow_headers=["*"],
)

# Register exceptions
register_exception_handlers(app)

# Include Routers
app.include_router(auth_router, prefix=f"{settings.API_V1_STR}/auth", tags=["auth"])
app.include_router(workspaces_router, prefix=f"{settings.API_V1_STR}/workspaces", tags=["workspaces"])
app.include_router(documents_router, prefix=f"{settings.API_V1_STR}/documents", tags=["documents"])
app.include_router(chats_router, prefix=f"{settings.API_V1_STR}/chats", tags=["chats"])
app.include_router(study_router, prefix=f"{settings.API_V1_STR}/study", tags=["study"])
app.include_router(tutor_router, prefix=f"{settings.API_V1_STR}/tutor", tags=["tutor"])
app.include_router(chapters_router, prefix=f"{settings.API_V1_STR}/chapters", tags=["chapters"])


@app.get("/")
def read_root():
    return {
        "status": "healthy",
        "project": settings.PROJECT_NAME,
        "version": "1.0.0"
    }
