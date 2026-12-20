from collections import OrderedDict
from time import monotonic

from fastapi import Request
from fastapi.responses import JSONResponse


class RequestLimits:
    """Bound request counters per process. Use ingress limits for multiple replicas."""

    def __init__(self):
        self.hits = OrderedDict()

    async def __call__(self, request: Request, call_next):
        path = request.url.path
        length = request.headers.get("content-length")
        if path.startswith("/api/v1/") and length and length.isdecimal() and int(length) > 16384:
            return JSONResponse(
                {"detail": "Request body is too large."}, 413, headers={"Cache-Control": "no-store"}
            )
        group = None
        if path.startswith("/api/v1/public/") and request.method == "POST":
            group, limit = "intake", 40
        elif path.startswith("/api/v1/tickets/") and request.method == "POST":
            group, limit = "ticket_writes", 40
        elif (
            path == "/api/v1/auth/session"
            or "Authorization" in request.headers
            and path.startswith("/api/v1/")
        ):
            group, limit = "credentials", 180
        elif path.startswith("/api/v1/public/"):
            group, limit = "public_reads", 180
        if group:
            client = request.client.host if request.client else "unknown"
            key = (client, group)
            current = monotonic()
            start, count = self.hits.get(key, (current, 0))
            if current - start >= 60:
                start, count = current, 0
            if count >= limit:
                return JSONResponse(
                    {"detail": "Too many requests."},
                    429,
                    headers={
                        "Retry-After": str(max(1, int(61 - (current - start)))),
                        "Cache-Control": "no-store",
                    },
                )
            self.hits[key] = (start, count + 1)
            self.hits.move_to_end(key)
            if len(self.hits) > 4096:
                self.hits.popitem(last=False)
        response = await call_next(request)
        if path.startswith("/api/v1/"):
            response.headers["Cache-Control"] = "no-store"
        return response
