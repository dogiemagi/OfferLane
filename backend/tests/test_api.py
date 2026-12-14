"""API tests: accounts, ownership, plans, stories, sharing, rate limits and AI safety filters.
No network: AI calls are replaced with fakes."""
from app import llm, ratelimit
from app.schemas import (Experiences, ExperiencesRequest, PlanRequest, Question, QuestionBatch, PlanOutline,
                         ReportedQuestion, Source, StudyPlan)


# ---- accounts ----

def test_ai_requires_login(anon):
    assert anon.post("/api/quiz", json={}).status_code == 401


def test_register_login_logout(anon):
    assert anon.post("/api/auth/register", json={"name": "A", "email": "A@Example.test", "password": "password123"}).status_code == 200
    assert anon.post("/api/auth/register", json={"name": "A", "email": "a@example.test", "password": "password123"}).status_code == 409
    assert anon.get("/api/me").json()["email"] == "a@example.test"
    anon.post("/api/auth/logout")
    assert anon.get("/api/me").status_code == 401
    assert anon.post("/api/auth/login", json={"email": "a@example.test", "password": "wrong"}).status_code == 401
    assert anon.post("/api/auth/login", json={"email": "A@example.test", "password": "password123"}).status_code == 200


def test_short_password_rejected(anon):
    assert anon.post("/api/auth/register", json={"name": "A", "email": "b@example.test", "password": "short"}).status_code == 422


# ---- plans and ownership ----

def test_plan_progress_and_stats(client, plan_id):
    assert client.patch(f"/api/plans/{plan_id}", json={"done": {"0-0": True}}).json()["ready"] == 1
    s = client.get("/api/stats").json()
    assert (s["plans"], s["ready"], s["questions"]) == (1, 1, 2)


def test_users_cannot_see_each_others_plans(client, plan_id, anon):
    anon.post("/api/auth/register", json={"name": "B", "email": "other@example.test", "password": "password123"})
    assert anon.get(f"/api/plans/{plan_id}").status_code == 404
    assert anon.patch(f"/api/plans/{plan_id}", json={"done": {}}).status_code == 404
    assert anon.delete(f"/api/plans/{plan_id}").status_code == 404


def test_delete_account_removes_data(client, plan_id):
    assert client.delete("/api/me").status_code == 200
    assert client.get("/api/me").status_code == 401


# ---- stories ----

def test_story_crud(client):
    s = client.post("/api/stories", json={"title": "Deadline save", "action": "I split the work", "tags": ["Deadline"]}).json()
    assert client.get("/api/stories").json()[0]["title"] == "Deadline save"
    assert client.put(f"/api/stories/{s['id']}", json={"title": "Renamed"}).json()["title"] == "Renamed"
    assert client.delete(f"/api/stories/{s['id']}").status_code == 200
    assert client.get("/api/stories").json() == []


# ---- sharing ----

def test_share_report_is_public_and_revocable(client, plan_id, anon):
    token = client.post(f"/api/plans/{plan_id}/share").json()["token"]
    report = anon.get(f"/api/shared/{token}").json()
    assert report["total"] == 2 and report["role"] == "SDE"
    assert "profile" not in report and "intro" not in report  # never leaks resume details or answers
    client.delete(f"/api/plans/{plan_id}/share")
    assert anon.get(f"/api/shared/{token}").status_code == 404


# ---- rate limits ----

def test_login_is_rate_limited(anon):
    codes = [anon.post("/api/auth/login", json={"email": "x@example.test", "password": "nope"}).status_code for _ in range(11)]
    assert codes[:10] == [401] * 10 and codes[10] == 429


def test_limiter_window():
    ratelimit.check("k", 2, 60)
    ratelimit.check("k", 2, 60)
    try:
        ratelimit.check("k", 2, 60)
        raise AssertionError("expected 429")
    except Exception as e:  # HTTPException
        assert getattr(e, "status_code", None) == 429


# ---- AI safety filters (fake model output) ----

def test_made_up_links_are_dropped(monkeypatch):
    from app import websearch
    monkeypatch.setattr(websearch, "search", lambda q, d=None, n=6: [{"title": "GfG", "url": "https://www.geeksforgeeks.org/real", "content": "Asked: reverse a string"}])
    fake = Experiences(company="", role="", summary="s", rounds=[], tips=[],
                       questions=[ReportedQuestion(q="Reverse a string", a="Slice", source_url="https://www.geeksforgeeks.org/real"),
                                  ReportedQuestion(q="Invented", a="x", source_url="https://made-up.example")],
                       sources=[Source(title="", url="https://www.geeksforgeeks.org/real"), Source(title="x", url="https://made-up.example")])
    monkeypatch.setattr(llm, "structured", lambda parts, schema, effort: fake)
    out = llm.collect_experiences(ExperiencesRequest(company="Acme", role="SDE"))
    assert [q.q for q in out.questions] == ["Reverse a string"]
    assert [s.url for s in out.sources] == ["https://www.geeksforgeeks.org/real"]


def test_quiz_answers_are_shuffled(monkeypatch):
    from app.schemas import Quiz, QuizItem, QuizRequest
    monkeypatch.setattr(llm, "structured", lambda *a: Quiz(items=[QuizItem(question=f"Q{i}", options=["RIGHT", "a", "b", "c"], answer_index=0, explanation="e") for i in range(40)]))
    q = llm.make_quiz(QuizRequest(role="r", topic="t", material=["m"]))
    assert all(i.options[i.answer_index] == "RIGHT" for i in q.items)
    assert len({i.answer_index for i in q.items}) > 1


def test_plan_build_dedupes_questions(monkeypatch):
    def fake(parts, schema, effort):
        if schema is QuestionBatch:
            return QuestionBatch(questions=[Question(q="Same?", a="a"), Question(q="same?", a="b"), Question(q="Other", a="c")])
        if schema is PlanOutline:
            return PlanOutline(headline="h", plan=[], intro="i")
    monkeypatch.setattr(llm, "structured", fake)
    plan: StudyPlan = llm.build_plan(PlanRequest.model_validate({"profile": {}, "goal": {"role": "SDE", "focus": ["General HR"]}}))
    assert [q.q for q in plan.sections[0].questions] == ["Same?", "Other"]
