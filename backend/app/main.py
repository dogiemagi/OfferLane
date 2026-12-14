"""FastAPI app: accounts, saved plans and the AI endpoints (all AI endpoints require login)."""
import logging
from pathlib import Path

from dotenv import load_dotenv

load_dotenv(Path(__file__).resolve().parent.parent / ".env")  # before providers read env vars

import anthropic
from fastapi import Depends, FastAPI, HTTPException, UploadFile
from fastapi.concurrency import run_in_threadpool
from google.genai import errors as genai_errors
from fastapi.middleware.cors import CORSMiddleware

from typing import Literal

from pydantic import BaseModel, Field

from . import agent, auth, store, stories, websearch
from . import ratelimit as rl
from .llm import (LLMError, build_plan, collect_experiences, extract_profile, feedback, make_quiz, mock_report, more_questions,
                  review_resume)
from .schemas import (Experiences, ExperiencesRequest, ExtractedProfile, Feedback, FeedbackRequest, MockReport, MockRequest, MoreRequest,
                      PlanRequest, QuestionBatch, Quiz, QuizRequest, ResumeReview, ResumeReviewRequest,
                      StudyPlan)

log = logging.getLogger("prep")
app = FastAPI(title="Interview prep coach")
app.include_router(auth.router)
app.include_router(store.router)
app.include_router(stories.router)
AUTH = Depends(auth.current_user)  # AI calls cost money, so only signed-in users can make them
app.add_middleware(
    CORSMiddleware,
    allow_origins=["http://localhost:5173"],
    allow_credentials=True,
    allow_methods=["*"],
    allow_headers=["*"],
)

MAX_BYTES = 5 * 1024 * 1024
ALLOWED = (".pdf", ".txt", ".md")


def _fail(e: Exception) -> HTTPException:
    if isinstance(e, LLMError):
        return HTTPException(422, str(e))
    if isinstance(e, genai_errors.APIError):  # Gemini
        if e.code == 429:
            return HTTPException(429, "Free-tier limit reached. Wait a minute and try again.")
        if e.code in (500, 503, 504):
            return HTTPException(503, "Gemini is busy right now. Try again in a minute.")
        if e.code in (400, 401, 403) and "key" in str(e).lower():
            return HTTPException(500, "The server's Gemini API key is missing or invalid.")
        log.exception("Gemini API error")
        return HTTPException(502, "The AI service had a problem. Please try again.")
    if isinstance(e, anthropic.RateLimitError):
        return HTTPException(429, "Too many requests. Wait a minute and try again.")
    if isinstance(e, anthropic.AuthenticationError) or (
        isinstance(e, TypeError) and "authentication" in str(e)  # no key or sign-in configured
    ):
        return HTTPException(500, "The server's Claude credentials are missing or invalid.")
    if isinstance(e, anthropic.APIStatusError):
        log.exception("Claude API error")
        return HTTPException(502, "The AI service had a problem. Please try again.")
    if isinstance(e, anthropic.APIConnectionError):
        return HTTPException(503, "Could not reach the AI service.")
    log.exception("Unexpected error")
    return HTTPException(500, "Something went wrong.")


@app.get("/api/health")
def health():
    return {"ok": True}


@app.post("/api/resume", dependencies=[rl.by_user("resume", 10, 600)], response_model=ExtractedProfile)
async def resume(file: UploadFile):
    name = (file.filename or "").lower()
    if not name.endswith(ALLOWED):
        raise HTTPException(400, "Upload a PDF, .txt or .md file.")
    data = await file.read()
    if len(data) > MAX_BYTES:
        raise HTTPException(400, "File is larger than 5 MB.")
    try:
        return await run_in_threadpool(extract_profile, data, name)
    except Exception as e:  # mapped to a user-friendly message
        raise _fail(e) from e


@app.post("/api/plan", dependencies=[rl.by_user("plan", 5, 3600)], response_model=StudyPlan)
def plan(req: PlanRequest):
    try:
        return build_plan(req)
    except Exception as e:
        raise _fail(e) from e


@app.post("/api/more", dependencies=[rl.by_user("more", 20, 600)], response_model=QuestionBatch)
def more(req: MoreRequest):
    """Ten more questions for one section, avoiding ones the user already has."""
    try:
        return QuestionBatch(questions=more_questions(req))
    except Exception as e:
        raise _fail(e) from e


@app.post("/api/quiz", dependencies=[rl.by_user("quiz", 20, 600)], response_model=Quiz)
def quiz(req: QuizRequest):
    """Multiple-choice revision quiz from a section's questions."""
    try:
        return make_quiz(req)
    except Exception as e:
        raise _fail(e) from e


@app.post("/api/mock-report", dependencies=[rl.by_user("mock", 15, 600)], response_model=MockReport)
def mock(req: MockRequest):
    """Score a full mock interview."""
    try:
        return mock_report(req)
    except Exception as e:
        raise _fail(e) from e


@app.post("/api/resume-review", dependencies=[rl.by_user("review", 10, 600)], response_model=ResumeReview)
def resume_review(req: ResumeReviewRequest):
    """ATS score, missing keywords and bullet rewrites for the target role."""
    try:
        return review_resume(req)
    except Exception as e:
        raise _fail(e) from e


@app.post("/api/experiences", dependencies=[rl.by_user("experiences", 10, 3600)], response_model=Experiences)
def experiences(req: ExperiencesRequest):
    """Search the web for questions candidates reported at a company and summarise them with source links."""
    try:
        return collect_experiences(req)
    except Exception as e:
        raise _fail(e) from e


@app.get("/api/experiences/status", dependencies=[AUTH])
def experiences_status():
    return {"web_search": websearch.available()}


class ChatMessage(BaseModel):
    role: Literal["user", "assistant"]
    text: str = Field(min_length=1, max_length=4000)


class ChatIn(BaseModel):
    messages: list[ChatMessage] = Field(min_length=1, max_length=40)


@app.post("/api/plans/{plan_id}/chat")
def coach_chat(plan_id: int, body: ChatIn, user: auth.User = Depends(auth.current_user)):
    """OfferLane Coach: a tool-using agent working on this user's plan."""
    rl.check(f"chat:user:{user.id}", 30, 600)
    rl.check(f"ai-total:user:{user.id}", 120, 3600)
    if body.messages[-1].role != "user":
        raise HTTPException(400, "The last message must be from you.")
    try:
        return agent.chat(user.id, plan_id, [m.model_dump() for m in body.messages])
    except Exception as e:
        raise _fail(e) from e


@app.post("/api/stories/draft", dependencies=[rl.by_user("story", 20, 600)], response_model=stories.StoryDraft)
def story_draft(body: stories.DraftIn):
    """Turn rough notes into a STAR story (or polish one), without inventing facts."""
    try:
        return stories.draft_story(body)
    except Exception as e:
        raise _fail(e) from e


@app.post("/api/feedback", dependencies=[rl.by_user("feedback", 40, 600)], response_model=Feedback)
def answer_feedback(req: FeedbackRequest):
    """Score a practice answer and suggest a better version."""
    try:
        return feedback(req)
    except Exception as e:
        raise _fail(e) from e
