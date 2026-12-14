"""Small in-memory sliding-window rate limiter (single process).

Protects login from password guessing and AI endpoints from runaway cost. For several
server processes, move the counters to Redis; the interface stays the same.
"""
import os
import threading
import time
from collections import defaultdict, deque

from fastapi import Depends, HTTPException, Request

ENABLED = os.getenv("RATE_LIMITS", "on").lower() != "off"
_hits: dict[str, deque] = defaultdict(deque)
_lock = threading.Lock()


def check(key: str, limit: int, window: int) -> None:
    """Record one hit for `key`; raise 429 if more than `limit` hits in the last `window` seconds."""
    if not ENABLED:
        return
    now = time.monotonic()
    with _lock:
        q = _hits[key]
        while q and q[0] <= now - window:
            q.popleft()
        if len(q) >= limit:
            wait = int(q[0] + window - now) + 1
            raise HTTPException(429, f"Too many requests. Please wait {wait} seconds and try again.",
                                headers={"Retry-After": str(wait)})
        q.append(now)


def reset() -> None:
    with _lock:
        _hits.clear()


def client_ip(request: Request) -> str:
    return request.client.host if request.client else "unknown"


def by_ip(name: str, limit: int, window: int):
    """Dependency: limit by client IP (for login and sign-up)."""
    def dep(request: Request):
        check(f"{name}:ip:{client_ip(request)}", limit, window)
    return Depends(dep)


def by_user(name: str, limit: int, window: int):
    """Dependency: require login and limit by user id (for AI endpoints)."""
    from .auth import User, current_user  # imported here: auth also uses this module
    def dep(user: User = Depends(current_user)) -> User:
        check(f"{name}:user:{user.id}", limit, window)
        check(f"ai-total:user:{user.id}", 120, 3600)  # overall AI budget per user per hour
        return user
    return Depends(dep)
