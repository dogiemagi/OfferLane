"""Pydantic models shared by the API and Claude's structured outputs."""
from typing import Literal

from pydantic import BaseModel, Field

Level = Literal["Fresher", "Intern experience", "0-2 years", "2+ years"]


class Profile(BaseModel):
    name: str = ""
    level: Level = "Fresher"
    education: str = ""
    skills: list[str] = Field(default_factory=list)
    experience: str = ""
    projects: str = ""


class ExtractedProfile(Profile):
    suggested_role: str = ""


class Goal(BaseModel):
    role: str = Field(min_length=2, max_length=80)
    timeline: Literal["3 days", "1 week", "2 weeks", "1 month"] = "2 weeks"
    focus: list[str] = Field(min_length=1, max_length=10)
    company: str = Field(default="", max_length=100)
    company_details: str = Field(default="", max_length=2000)  # website, job post or notes
    job_description: str = Field(default="", max_length=8000)  # pasted JD: tailors every question


class Source(BaseModel):
    title: str
    url: str


class PlanRequest(BaseModel):
    profile: Profile
    goal: Goal


class DayPlan(BaseModel):
    day: str
    focus: str
    tasks: list[str]


class Question(BaseModel):
    q: str
    difficulty: Literal["Easy", "Medium", "Hard"] = "Medium"
    key_points: list[str] = Field(default_factory=list)  # what the interviewer listens for
    a: str  # model answer
    code: str = ""  # optional code snippet for coding/technical questions
    code_lang: str = ""  # e.g. python, java, sql, javascript
    follow_ups: list[str] = Field(default_factory=list)  # likely next questions
    mistakes: str = ""  # common mistakes to avoid
    tip: str = ""
    source_url: str = ""  # only set when the question came from company research


class QuestionBatch(BaseModel):
    questions: list[Question]


class PlanOutline(BaseModel):
    headline: str
    plan: list[DayPlan]
    intro: str


class MoreRequest(BaseModel):
    profile: Profile
    goal: Goal
    section: str = Field(min_length=2, max_length=120)
    existing: list[str] = Field(default_factory=list, max_length=300)


class FeedbackRequest(BaseModel):
    role: str = Field(max_length=80)
    question: str = Field(max_length=1000)
    model_answer: str = Field(default="", max_length=6000)
    user_answer: str = Field(min_length=10, max_length=6000)


class Feedback(BaseModel):
    score: int = Field(ge=1, le=10)
    verdict: str  # one sentence
    strengths: list[str]
    improve: list[str]
    better_answer: str


class Section(BaseModel):
    title: str
    why: str
    questions: list[Question]


class CompanyInsight(BaseModel):
    summary: str  # interview process, rounds, what they value
    rounds: list[str]
    sources: list[Source]


class StudyPlan(BaseModel):
    headline: str
    plan: list[DayPlan]
    sections: list[Section]
    intro: str
    company: CompanyInsight | None = None
    experiences: "Experiences | None" = None
    srs: dict[str, dict] = Field(default_factory=dict)  # flashcard schedule: card id -> {box, due}


# ---- Learning tools ----

class QuizItem(BaseModel):
    question: str
    options: list[str] = Field(min_length=4, max_length=4)
    answer_index: int = Field(ge=0, le=3)
    explanation: str


class Quiz(BaseModel):
    items: list[QuizItem]


class QuizRequest(BaseModel):
    role: str = Field(max_length=80)
    topic: str = Field(max_length=120)
    material: list[str] = Field(min_length=1, max_length=40)  # question + key points per entry
    count: int = Field(default=8, ge=3, le=15)


class MockAnswer(BaseModel):
    question: str = Field(max_length=1000)
    answer: str = Field(default="", max_length=6000)
    seconds: int = Field(default=0, ge=0)


class MockRequest(BaseModel):
    role: str = Field(max_length=80)
    company: str = Field(default="", max_length=100)
    answers: list[MockAnswer] = Field(min_length=1, max_length=12)


class MockItem(BaseModel):
    score: int = Field(ge=0, le=10)
    comment: str


class MockReport(BaseModel):
    overall: int = Field(ge=0, le=100)
    verdict: str
    strengths: list[str]
    weak_areas: list[str]
    next_steps: list[str]
    items: list[MockItem]  # same order as the answers


class Rewrite(BaseModel):
    before: str
    after: str


class ResumeReview(BaseModel):
    ats_score: int = Field(ge=0, le=100)
    summary: str
    strengths: list[str]
    issues: list[str]
    missing_keywords: list[str]
    rewrites: list[Rewrite]


class ResumeReviewRequest(BaseModel):
    profile: Profile
    role: str = Field(max_length=80)
    company: str = Field(default="", max_length=100)


# ---- Real interview experiences collected from the web ----

class ReportedQuestion(BaseModel):
    q: str
    round: str = ""  # e.g. Online test, Technical, Managerial, HR
    a: str  # how to answer it (model answer)
    code: str = ""
    code_lang: str = ""
    source_url: str  # page where a candidate reported it


class Experiences(BaseModel):
    company: str
    role: str
    summary: str  # what candidates say about the process
    rounds: list[str]
    questions: list[ReportedQuestion]
    tips: list[str]
    sources: list[Source]
    collected_at: str = ""


class ExperiencesRequest(BaseModel):
    company: str = Field(min_length=1, max_length=100)
    role: str = Field(min_length=2, max_length=80)


StudyPlan.model_rebuild()
