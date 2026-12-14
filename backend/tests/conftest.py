"""Test setup: a throwaway SQLite database and no real AI or web calls."""
import os
import sys
import tempfile
from pathlib import Path

import pytest

# Must be set before the app (and its database module) is imported.
_tmp = tempfile.mkdtemp(prefix="offerlane-test-")
os.environ["DB_PATH"] = str(Path(_tmp) / "test.db")
os.environ.setdefault("LLM_PROVIDER", "gemini")
os.environ["GEMINI_API_KEY"] = "test-key-not-used"
os.environ.pop("TAVILY_API_KEY", None)
sys.path.insert(0, str(Path(__file__).resolve().parent.parent))

from fastapi.testclient import TestClient  # noqa: E402

from app import ratelimit  # noqa: E402
from app.main import app  # noqa: E402


@pytest.fixture(autouse=True)
def _fresh_limits():
    ratelimit.reset()
    yield
    ratelimit.reset()


_n = 0


@pytest.fixture
def client():
    """A logged-in client with its own new account."""
    global _n
    _n += 1
    c = TestClient(app)
    r = c.post("/api/auth/register", json={"name": f"Test User{_n}", "email": f"user{_n}@example.test", "password": "password123"})
    assert r.status_code == 200, r.text
    return c


@pytest.fixture
def anon():
    return TestClient(app)


SAMPLE_PLAN = {
    "headline": "h", "plan": [{"day": "Day 1", "focus": "Basics", "tasks": ["Read"]}], "intro": "Hi",
    "sections": [{"title": "General HR", "why": "w", "questions": [{"q": "Tell me about yourself", "a": "A"}, {"q": "Why us?", "a": "B"}]}],
}


@pytest.fixture
def plan_id(client):
    r = client.post("/api/plans", json={"profile": {"name": "Test User"}, "goal": {"role": "SDE", "focus": ["General HR"]}, "plan": SAMPLE_PLAN})
    assert r.status_code == 200, r.text
    return r.json()["id"]
