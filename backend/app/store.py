"""Saved plans, progress, mock interview history and dashboard stats, all per user."""
from datetime import date, timedelta

from fastapi import APIRouter, Depends, HTTPException
from pydantic import BaseModel, Field

from .auth import User, current_user
from .db import j, now, touch_activity, tx, unj
from .schemas import Goal, MockAnswer, MockReport, Profile, ResumeReview, StudyPlan

router = APIRouter(prefix="/api")


class PlanSummary(BaseModel):
    id: int
    role: str
    company: str
    timeline: str
    total: int
    ready: int
    created_at: str
    updated_at: str


class SavedPlan(BaseModel):
    id: int
    profile: Profile
    goal: Goal
    plan: StudyPlan
    done: dict[str, bool]
    review: ResumeReview | None
    created_at: str
    updated_at: str


class NewPlan(BaseModel):
    profile: Profile
    goal: Goal
    plan: StudyPlan


class PlanPatch(BaseModel):
    profile: Profile | None = None
    goal: Goal | None = None
    plan: StudyPlan | None = None
    done: dict[str, bool] | None = Field(default=None, max_length=5000)
    review: ResumeReview | None = None


class NewMock(BaseModel):
    plan_id: int | None = None
    answers: list[MockAnswer] = Field(max_length=12)
    report: MockReport


class MockSummary(BaseModel):
    id: int
    plan_id: int | None
    overall: int
    questions: int
    created_at: str


class Stats(BaseModel):
    plans: int
    questions: int
    ready: int
    mocks: list[MockSummary]  # newest last, up to 20
    best_mock: int | None
    streak: int  # consecutive active days ending today or yesterday
    active_days: list[str]  # last 28 days that had activity


def _count(plan_json: str, done_json: str) -> tuple[int, int]:
    plan = unj(plan_json) or {}
    total = sum(len(s.get("questions", [])) for s in plan.get("sections", []))
    ready = sum(1 for v in (unj(done_json) or {}).values() if v)
    return total, ready


def _row_or_404(con, plan_id: int, user_id: int):
    row = con.execute("SELECT * FROM plans WHERE id = ? AND user_id = ?", (plan_id, user_id)).fetchone()
    if not row:
        raise HTTPException(404, "Plan not found.")
    return row


def _saved(row) -> SavedPlan:
    return SavedPlan(id=row["id"], profile=unj(row["profile"]), goal=unj(row["goal"]), plan=unj(row["plan"]),
                     done=unj(row["done"]) or {}, review=unj(row["review"]),
                     created_at=row["created_at"], updated_at=row["updated_at"])


@router.get("/plans", response_model=list[PlanSummary])
def list_plans(user: User = Depends(current_user)):
    with tx() as con:
        rows = con.execute("SELECT id, goal, plan, done, created_at, updated_at FROM plans WHERE user_id = ? "
                           "ORDER BY updated_at DESC", (user.id,)).fetchall()
    out = []
    for r in rows:
        g = unj(r["goal"])
        total, ready = _count(r["plan"], r["done"])
        out.append(PlanSummary(id=r["id"], role=g.get("role", ""), company=g.get("company", ""), timeline=g.get("timeline", ""),
                               total=total, ready=ready, created_at=r["created_at"], updated_at=r["updated_at"]))
    return out


@router.post("/plans", response_model=SavedPlan)
def create_plan(body: NewPlan, user: User = Depends(current_user)):
    ts = now()
    with tx() as con:
        cur = con.execute("INSERT INTO plans(user_id, profile, goal, plan, done, created_at, updated_at) VALUES (?,?,?,?,?,?,?)",
                          (user.id, j(body.profile.model_dump()), j(body.goal.model_dump()), j(body.plan.model_dump()), "{}", ts, ts))
        touch_activity(con, user.id)
        return _saved(_row_or_404(con, cur.lastrowid, user.id))


@router.get("/plans/{plan_id}", response_model=SavedPlan)
def get_plan(plan_id: int, user: User = Depends(current_user)):
    with tx() as con:
        return _saved(_row_or_404(con, plan_id, user.id))


@router.patch("/plans/{plan_id}", response_model=PlanSummary)
def patch_plan(plan_id: int, body: PlanPatch, user: User = Depends(current_user)):
    fields: dict[str, str] = {}
    for k in ("profile", "goal", "plan", "review"):
        v = getattr(body, k)
        if v is not None:
            fields[k] = j(v.model_dump())
    if body.done is not None:
        fields["done"] = j(body.done)
    with tx() as con:
        _row_or_404(con, plan_id, user.id)
        if fields:
            sets = ", ".join(f"{k} = ?" for k in fields)
            con.execute(f"UPDATE plans SET {sets}, updated_at = ? WHERE id = ?", (*fields.values(), now(), plan_id))
            touch_activity(con, user.id)
        r = _row_or_404(con, plan_id, user.id)
    g = unj(r["goal"])
    total, ready = _count(r["plan"], r["done"])
    return PlanSummary(id=r["id"], role=g.get("role", ""), company=g.get("company", ""), timeline=g.get("timeline", ""),
                       total=total, ready=ready, created_at=r["created_at"], updated_at=r["updated_at"])


@router.delete("/plans/{plan_id}")
def delete_plan(plan_id: int, user: User = Depends(current_user)):
    with tx() as con:
        _row_or_404(con, plan_id, user.id)
        con.execute("DELETE FROM plans WHERE id = ?", (plan_id,))
    return {"ok": True}


@router.post("/mocks", response_model=MockSummary)
def save_mock(body: NewMock, user: User = Depends(current_user)):
    ts = now()
    with tx() as con:
        if body.plan_id is not None:
            _row_or_404(con, body.plan_id, user.id)
        cur = con.execute("INSERT INTO mocks(user_id, plan_id, overall, data, created_at) VALUES (?,?,?,?,?)",
                          (user.id, body.plan_id, body.report.overall,
                           j({"answers": [a.model_dump() for a in body.answers], "report": body.report.model_dump()}), ts))
        touch_activity(con, user.id)
    return MockSummary(id=cur.lastrowid, plan_id=body.plan_id, overall=body.report.overall, questions=len(body.answers), created_at=ts)


@router.get("/stats", response_model=Stats)
def stats(user: User = Depends(current_user)):
    with tx() as con:
        plans = con.execute("SELECT plan, done FROM plans WHERE user_id = ?", (user.id,)).fetchall()
        mocks = con.execute("SELECT id, plan_id, overall, data, created_at FROM mocks WHERE user_id = ? "
                            "ORDER BY created_at DESC LIMIT 20", (user.id,)).fetchall()
        days = {r["day"] for r in con.execute("SELECT day FROM activity WHERE user_id = ? AND day >= ?",
                                               (user.id, (date.today() - timedelta(days=60)).isoformat()))}
    totals = [_count(p["plan"], p["done"]) for p in plans]
    streak, d = 0, date.today()
    if d.isoformat() not in days:
        d -= timedelta(days=1)  # streak still counts if you were active yesterday
    while d.isoformat() in days:
        streak += 1
        d -= timedelta(days=1)
    m = [MockSummary(id=r["id"], plan_id=r["plan_id"], overall=r["overall"],
                     questions=len((unj(r["data"]) or {}).get("answers", [])), created_at=r["created_at"]) for r in mocks][::-1]
    cutoff = (date.today() - timedelta(days=27)).isoformat()
    return Stats(plans=len(plans), questions=sum(t for t, _ in totals), ready=sum(r for _, r in totals), mocks=m,
                 best_mock=max((x.overall for x in m), default=None), streak=streak,
                 active_days=sorted(x for x in days if x >= cutoff))


# ---- Shareable progress report (read-only, revocable) ----

class ShareInfo(BaseModel):
    token: str | None


class ReportSection(BaseModel):
    title: str
    ready: int
    total: int


class PublicReport(BaseModel):
    name: str
    role: str
    company: str
    timeline: str
    day: int
    total_days: int
    ready: int
    total: int
    sections: list[ReportSection]
    mocks: list[MockSummary]
    stories: int
    updated_at: str


@router.get("/plans/{plan_id}/share", response_model=ShareInfo)
def get_share(plan_id: int, user: User = Depends(current_user)):
    with tx() as con:
        return ShareInfo(token=_row_or_404(con, plan_id, user.id)["share_token"])


@router.post("/plans/{plan_id}/share", response_model=ShareInfo)
def create_share(plan_id: int, user: User = Depends(current_user)):
    import secrets
    with tx() as con:
        row = _row_or_404(con, plan_id, user.id)
        token = row["share_token"] or secrets.token_urlsafe(16)
        con.execute("UPDATE plans SET share_token = ? WHERE id = ?", (token, plan_id))
    return ShareInfo(token=token)


@router.delete("/plans/{plan_id}/share", response_model=ShareInfo)
def revoke_share(plan_id: int, user: User = Depends(current_user)):
    with tx() as con:
        _row_or_404(con, plan_id, user.id)
        con.execute("UPDATE plans SET share_token = NULL WHERE id = ?", (plan_id,))
    return ShareInfo(token=None)


@router.get("/shared/{token}", response_model=PublicReport)
def public_report(token: str):
    """No login: anyone with the link sees progress only, never resume details or answers."""
    if len(token) < 16:
        raise HTTPException(404, "This report link is invalid or was turned off.")
    with tx() as con:
        r = con.execute("SELECT p.*, u.name AS uname FROM plans p JOIN users u ON u.id = p.user_id WHERE p.share_token = ?",
                        (token,)).fetchone()
        if not r:
            raise HTTPException(404, "This report link is invalid or was turned off.")
        mocks = con.execute("SELECT id, plan_id, overall, data, created_at FROM mocks WHERE plan_id = ? ORDER BY created_at",
                            (r["id"],)).fetchall()
        n_stories = con.execute("SELECT COUNT(*) AS n FROM stories WHERE user_id = ?", (r["user_id"],)).fetchone()["n"]
    goal, plan, done = unj(r["goal"]), unj(r["plan"]) or {}, unj(r["done"]) or {}
    secs = [ReportSection(title=s["title"], total=len(s.get("questions", [])),
                          ready=sum(1 for qi in range(len(s.get("questions", []))) if done.get(f"{si}-{qi}")))
            for si, s in enumerate(plan.get("sections", []))]
    total_days = {"3 days": 3, "1 week": 7, "2 weeks": 14, "1 month": 30}.get(goal.get("timeline", ""), 14)
    start = date.fromisoformat(r["created_at"][:10])
    day = max(1, min(total_days, (date.today() - start).days + 1))
    return PublicReport(
        name=(r["uname"] or "").split(" ")[0], role=goal.get("role", ""), company=goal.get("company", ""),
        timeline=goal.get("timeline", ""), day=day, total_days=total_days,
        ready=sum(s.ready for s in secs), total=sum(s.total for s in secs), sections=secs,
        mocks=[MockSummary(id=m["id"], plan_id=m["plan_id"], overall=m["overall"],
                           questions=len((unj(m["data"]) or {}).get("answers", [])), created_at=m["created_at"]) for m in mocks],
        stories=n_stories, updated_at=r["updated_at"])
