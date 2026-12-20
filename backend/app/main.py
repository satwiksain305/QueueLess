import logging

from fastapi import FastAPI, Request
from fastapi.exceptions import RequestValidationError
from fastapi.middleware.cors import CORSMiddleware
from fastapi.responses import JSONResponse
from sqlalchemy.exc import SQLAlchemyError

from app.api.health import router as health_router
from app.api.owner import router as owner_router
from app.api.queues import router as queue_router
from app.config import load_cors_origins
from app.security.limits import RequestLimits


def create_app() -> FastAPI:
    application = FastAPI(title="QueueLess API", redirect_slashes=False)
    application.middleware("http")(RequestLimits())

    @application.exception_handler(SQLAlchemyError)
    async def storage_error(_request: Request, _error: SQLAlchemyError):
        logging.getLogger("uvicorn.error").warning("Queue storage request failed")
        return JSONResponse(
            {"detail": "Queue storage temporarily unavailable."},
            503,
            headers={"Cache-Control": "no-store"},
        )

    @application.exception_handler(RequestValidationError)
    async def invalid_input(_request: Request, _error: RequestValidationError):
        return JSONResponse(
            {"detail": "Invalid request input."}, 422, headers={"Cache-Control": "no-store"}
        )

    origins = load_cors_origins()
    if origins:
        application.add_middleware(
            CORSMiddleware,
            allow_origins=origins,
            allow_methods=["GET", "POST", "PATCH"],
            allow_headers=["Authorization", "Content-Type", "Idempotency-Key"],
            allow_credentials=False,
        )
    application.include_router(health_router, prefix="/api")
    application.include_router(owner_router, prefix="/api")
    application.include_router(queue_router, prefix="/api")
    return application


app = create_app()
