from fastapi import FastAPI, Request, status
from fastapi.responses import JSONResponse
from app.core.logging import logger

class AppBaseException(Exception):
    """Base exception for app errors."""
    def __init__(self, message: str, status_code: int = status.HTTP_500_INTERNAL_SERVER_ERROR):
        self.message = message
        self.status_code = status_code
        super().__init__(message)


class EntityNotFoundException(AppBaseException):
    def __init__(self, entity_name: str, entity_id: str):
        super().__init__(
            message=f"{entity_name} with ID {entity_id} was not found.",
            status_code=status.HTTP_404_NOT_FOUND
        )


class AuthenticationException(AppBaseException):
    def __init__(self, message: str = "Authentication failed"):
        super().__init__(
            message=message,
            status_code=status.HTTP_401_UNAUTHORIZED
        )


class AuthorizationException(AppBaseException):
    def __init__(self, message: str = "Not enough permissions"):
        super().__init__(
            message=message,
            status_code=status.HTTP_403_FORBIDDEN
        )


class DocumentIngestionException(AppBaseException):
    def __init__(self, message: str):
        super().__init__(
            message=f"Document ingestion failed: {message}",
            status_code=status.HTTP_400_BAD_REQUEST
        )


def register_exception_handlers(app: FastAPI):
    @app.exception_handler(AppBaseException)
    async def app_exception_handler(request: Request, exc: AppBaseException):
        logger.error(f"Application error on {request.url.path}: {exc.message} (status: {exc.status_code})")
        return JSONResponse(
            status_code=exc.status_code,
            content={"detail": exc.message}
        )

    @app.exception_handler(Exception)
    async def global_exception_handler(request: Request, exc: Exception):
        logger.exception(f"Unhandled system error on {request.url.path}: {str(exc)}")
        return JSONResponse(
            status_code=status.HTTP_500_INTERNAL_SERVER_ERROR,
            content={"detail": "An unexpected error occurred. Please try again later."}
        )
