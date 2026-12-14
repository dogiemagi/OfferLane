"""STAR story bank: reusable Situation-Task-Action-Result stories for behavioural questions.

Stories belong to the user (not a plan), so the same stories work across every plan,
in answer practice and in the coach.
"""
from typing import Literal

from fastapi import APIRouter, Depends, HTTPException
from pydantic import BaseModel, Field

from .auth import User, current_user
from .db import j, now, touch_activity, tx, unj
from .providers import LLMError, structured
from .schemas import Profile

router = APIRouter(prefix="/api")

TAGS = ["Teamwork", "Leadership", "Conflict", "Challenge", "Failure", "Deadline", "Initiative", "Learning", "Problem solving", "Communication"]


class StoryIn(BaseModel):
    title: str = Field(min_length=2, max_length=120)
    situation: str = Field(default="", max_length=2000)
    task: str = Field(default="", max_length=2000)
    action: str = Field(default="", max_length=3000)
    result: str = Field(default="", max_length=2000)
    tags: list[str] = Field(default_factory=list, max_length=10)


class Story(StoryIn):
    id: int
    created_at: str
    updated_at: str


class StoryDraft(BaseModel):  # what the AI returns
    title: str
    situation: str
    task: str
    action: str
    result: str
    tags: list[str]
    gaps: list[str]  # facts the candidate should add, e.g. a number for the result


class DraftIn(BaseModel):
    notes: str = Field(min_length=15, max_length=4000)
    profile: Profile | None = None
    mode: Literal["draft", "polish"] = "draft"


def _row(r) -> Story:
    return Story(id=r["id"], created_at=r["created_at"], updated_at=r["updated_at"], **unj(r["data"]))


@router.get("/stories", response_model=list[Story])
def list_stories(user: User = Depends(current_user)):
    with tx() as con:
        rows = con.execute("SELECT * FROM stories WHERE user_id = ? ORDER BY updated_at DESC", (user.id,)).fetchall()
    return [_row(r) for r in rows]


@router.post("/stories", response_model=Story)
def create_story(body: StoryIn, user: User = Depends(current_user)):
    ts = now()
    with tx() as con:
        cur = con.execute("INSERT INTO stories(user_id, data, created_at, updated_at) VALUES (?,?,?,?)",
                          (user.id, j(body.model_dump()), ts, ts))
        touch_activity(con, user.id)
        return _row(con.execute("SELECT * FROM stories WHERE id = ?", (cur.lastrowid,)).fetchone())


@router.put("/stories/{story_id}", response_model=Story)
def update_story(story_id: int, body: StoryIn, user: User = Depends(current_user)):
    with tx() as con:
        if not con.execute("SELECT 1 FROM stories WHERE id = ? AND user_id = ?", (story_id, user.id)).fetchone():
            raise HTTPException(404, "Story not found.")
        con.execute("UPDATE stories SET data = ?, updated_at = ? WHERE id = ?", (j(body.model_dump()), now(), story_id))
        return _row(con.execute("SELECT * FROM stories WHERE id = ?", (story_id,)).fetchone())


@router.delete("/stories/{story_id}")
def delete_story(story_id: int, user: User = Depends(current_user)):
    with tx() as con:
        cur = con.execute("DELETE FROM stories WHERE id = ? AND user_id = ?", (story_id, user.id))
    if not cur.rowcount:
        raise HTTPException(404, "Story not found.")
    return {"ok": True}


def draft_story(body: DraftIn) -> StoryDraft:
    p = body.profile
    background = (f"Candidate background (for context only): skills {', '.join(p.skills)}; experience: {p.experience}; projects: {p.projects}."
                  if p else "")
    task = ("Turn these rough notes into a STAR story" if body.mode == "draft"
            else "Polish this existing STAR story: tighten wording, make the candidate's own actions specific, and make the result concrete")
    prompt = f"""You are an interview coach. {task} that a fresher can tell in about 90 seconds.

Rules:
- Use ONLY facts in the notes. Never invent numbers, names, tools, frequencies (e.g. don't turn "standups" into "daily standups") or outcomes. Keep every detail exactly as written.
- Only include a lesson learned if the notes state one; otherwise end the result with [add: what you learned]. Where a specific number or fact would make it stronger, write [add: what to add] in place and list it in `gaps`.
- First person. situation: 1-2 sentences of context. task: what YOU had to achieve. action: 3-5 specific steps YOU took (use "I", not "we"). result: the outcome and what you learned.
- title: a short name for the story (e.g. "Fixing the chatbot's slow search").
- tags: 1-4 from this list that the story can answer: {", ".join(TAGS)}.
- Plain text, no emoji.

{background}

NOTES:
{body.notes}"""
    d = structured([{"text": prompt}], StoryDraft, "low")
    d.tags = [t for t in d.tags if t in TAGS][:4]
    return d


def user_stories(user_id: int) -> list[Story]:
    with tx() as con:
        rows = con.execute("SELECT * FROM stories WHERE user_id = ? ORDER BY updated_at DESC", (user_id,)).fetchall()
    return [_row(r) for r in rows]
