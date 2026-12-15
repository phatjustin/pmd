import json
import logging
from time import perf_counter
from uuid import uuid4

from fastapi import Request
from fastapi.responses import JSONResponse

logger = logging.getLogger("pmd.requests")
logger.setLevel(logging.INFO)
if not logger.handlers:
    logger.addHandler(logging.StreamHandler())


async def log_request(request: Request, call_next):
    started = perf_counter()
    request_id = uuid4().hex
    request.state.request_id = request_id
    event: dict[str, object] = {"request_id": request_id, "method": request.method}
    try:
        response = await call_next(request)
    except Exception as exc:
        event["error_type"] = type(exc).__name__
        response = JSONResponse({"detail": "Internal server error"}, status_code=500)

    response.headers["X-Request-ID"] = request_id
    event.update(
        route=getattr(request.scope.get("route"), "path", "unmatched"),
        status=response.status_code,
        duration_ms=round((perf_counter() - started) * 1000, 2),
    )
    logger.log(logging.ERROR if response.status_code >= 500 else logging.INFO, json.dumps(event))
    return response
