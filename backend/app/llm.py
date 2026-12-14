"""Prompts and the prep-plan pipeline. Provider-specific calls live in app/providers.

Plan generation runs in parallel: one call for the outline (day plan, intro) and one
call per question section, so each section can be long and detailed.
"""
import random
from concurrent.futures import ThreadPoolExecutor

from . import websearch
from .providers import LLMError, search, structured
from .schemas import (CompanyInsight, ExtractedProfile, Feedback, FeedbackRequest, Goal, MoreRequest,
                      MockItem, MockReport, MockRequest, PlanOutline, PlanRequest, Profile, Question, QuestionBatch, Quiz,
                      QuizRequest, ResumeReview, ResumeReviewRequest, Section, StudyPlan, Experiences,
                      ExperiencesRequest, Source)

DAYS = {"3 days": 3, "1 week": 7, "2 weeks": 14, "1 month": 30}
FIRST_BATCH = 15  # questions per section in the first plan
MORE_BATCH = 10   # questions per "Load more" click

# What each focus area must cover. Keys match the frontend's FOCUS list.
SECTION_GUIDE = {
    "Role technical": "core technical concepts every interviewer asks for this role at this level, plus deep questions on the candidate's own skills (one or more per listed skill).",
    "Technical HR / managerial": "questions a manager asks to test judgement and ownership: explain your project end to end, architecture and trade-offs, a hard bug you fixed, a missed deadline, conflict in a team, learning a new tech fast, handling feedback, prioritising, what you'd improve.",
    "General HR": "tell me about yourself, why this company, why should we hire you, strengths, weaknesses, relocation, shifts, bond, salary expectation, career gap or low marks, 5-year plan, higher studies, handling pressure, failure, achievements, questions to ask the interviewer.",
    "My projects": "questions an interviewer asks about each listed project and internship: problem, your role, tech choices and why, architecture, challenges, testing, results, what you'd change, scaling it.",
    "Coding and DSA": "coding round questions for this role: arrays, strings, hashing, two pointers, linked lists, stacks/queues, trees, graphs, recursion, sorting/searching, DP basics. Answer with approach, complexity and short code.",
    "Core CS (OOP, DBMS, OS, CN)": "OOP pillars and design, DBMS and SQL queries, normalization, transactions, OS processes/threads/deadlock/memory, computer networks (OSI, TCP/UDP, HTTP, DNS).",
    "AI / ML / LLMs": "ML fundamentals, metrics, overfitting, deep learning, transformers, LLMs, RAG, embeddings, vector DBs, prompt engineering, evaluation, agents, MLOps.",
    "System design basics": "fresher-level design: URL shortener, chat app, rate limiter, caching, load balancing, databases choice, REST API design, scaling basics.",
    "Aptitude and reasoning": "aptitude round topics: percentages, profit and loss, time and work, speed and distance, probability, permutations, number series, puzzles, logical and verbal reasoning. Show the quick method.",
}


class _Ctx:
    """Shared prompt context for one candidate + goal."""

    def __init__(self, p: Profile, g: Goal):
        self.p, self.g = p, g
        self.text = f"""CANDIDATE (checked by the candidate):
Name: {p.name}
Level: {p.level}
Education: {p.education}
Skills: {", ".join(p.skills)}
Experience: {p.experience}
Projects: {p.projects}
TARGET: role "{g.role}"{f' at {g.company}' if g.company.strip() else ''}, interview in {g.timeline}."""
        if g.job_description.strip():
            self.text += f"""
JOB DESCRIPTION (tailor questions to these responsibilities and required skills; ask about each key requirement):
{g.job_description.strip()[:4000]}"""


ANSWER_RULES = """How to write each question:
- difficulty: Easy, Medium or Hard; mix all three, ordered easy to hard.
- key_points: 3-5 points the interviewer listens for.
- a: a complete model answer the candidate can adapt: first person for personal questions; for technical ones a clear definition, how it works, a concrete example (code or a real-world case) and where it's used. Use the candidate's real skills and projects where relevant. Never invent metrics or facts; write "[your number]" where a number is needed.
- code / code_lang: for coding, DSA, SQL, framework or any "how would you implement" question, put a short, correct, runnable snippet in `code` (no markdown fences) in the language the candidate is most likely to use (from their skills; SQL for database questions) and set `code_lang` (python, java, javascript, sql, cpp...). Format it like a real source file: one statement per line, real newline characters and 4-space indentation, never joining statements with semicolons. Add brief comments and state time/space complexity in a comment for algorithms. Leave both empty for HR and behavioural questions.
- follow_ups: 2-3 likely follow-up questions.
- mistakes: one or two common mistakes candidates make on this question.
- tip: one short delivery tip.
- Do not use emoji or decorative symbols anywhere.
- Cover the questions that are almost always asked first, then less common but important ones. No duplicates."""


def extract_profile(data: bytes, filename: str) -> ExtractedProfile:
    instructions = (
        "Extract the candidate profile from this resume. Use only facts written in it; "
        "leave a field empty if missing. skills: at most 25 short names. "
        "experience: one line per internship/job (role, company, duration, what they did). "
        "projects: one line per project (name - tech - what it does). "
        "suggested_role: the entry-level role this resume fits best."
    )
    if filename.lower().endswith(".pdf"):
        doc = {"pdf": data}
    else:
        text = data.decode("utf-8", errors="ignore").strip()
        if len(text) < 80:
            raise LLMError("This file has too little text to be a resume.")
        doc = {"text": f"RESUME:\n{text}"}
    return structured([doc, {"text": instructions}], ExtractedProfile, "low")


def research_company(company: str, role: str, details: str) -> tuple[str, dict[str, str]]:
    """Web research on the company's interviews. URLs come only from real search results."""
    prompt = f"""Research how "{company}" interviews candidates for the role "{role}" (entry level / fresher if possible).
{f"Extra details from the candidate: {details}" if details else ""}
Search for: the interview process and rounds, real questions candidates reported (technical, technical HR / managerial, and HR),
online assessment or coding test patterns, and the company's values, products and tech stack.
Prefer recent sources (Glassdoor, GeeksforGeeks interview experiences, AmbitionBox, LeetCode discuss, the company's careers site).
Write your findings as plain notes, one fact or question per line. If you find little or nothing reliable, say so plainly. Do not guess."""
    if websearch.available():  # real pages with text: cite each by URL
        pages = _web_gather(company, role)
        text = "\n\n".join(f"[{p['url']}] {p['title']}\n{p['content']}" for p in pages)
        return text, {p['url']: p['title'] for p in pages}
    return search(prompt)


def _questions(ctx: _Ctx, section: str, n: int, existing: list[str], research: str = "", sources: dict | None = None) -> list[Question]:
    guide = SECTION_GUIDE.get(section, f"the most important interview questions about {section} for this role.")
    if research:
        src = "\n".join(f"- {t}: {u}" for u, t in (sources or {}).items())
        extra = f"""
Use this web research on the company. Prefer questions candidates actually reported; set source_url to the exact URL a question came from (only from this list):
{src}

RESEARCH:
{research}"""
    else:
        extra = "\nLeave source_url empty."
    avoid = ("\nDo NOT repeat any of these questions already given:\n- " + "\n- ".join(existing[-150:])) if existing else ""
    prompt = f"""You are a senior engineer and interview coach preparing a candidate.
{ctx.text}

Write {n} interview questions for the section "{section}", covering: {guide}
{ANSWER_RULES}{extra}{avoid}"""
    batch = structured([{"text": prompt}], QuestionBatch, "medium")
    seen = {q.strip().lower() for q in existing}
    allowed = sources or {}
    out = []
    for q in batch.questions:
        if q.q.strip().lower() in seen:
            continue
        seen.add(q.q.strip().lower())
        if q.source_url not in allowed:  # keep only links the search really returned
            q.source_url = ""
        out.append(q)
    return out


def _why(section: str, g: Goal) -> str:
    return {
        "Role technical": f"The core of every {g.role} technical round.",
        "Technical HR / managerial": "Tests ownership and judgement; often decides close calls.",
        "General HR": "Asked in nearly every final round; easy marks if prepared.",
        "My projects": "Interviewers dig into what's on your resume. Know it cold.",
    }.get(section, f"Commonly asked for {g.role} roles.")


def build_plan(req: PlanRequest) -> StudyPlan:
    ctx = _Ctx(req.profile, req.goal)
    g = req.goal
    company = g.company.strip()
    days = DAYS[g.timeline]

    research, sources, research_error = "", {}, ""
    if company:
        try:
            research, sources = research_company(company, g.role, g.company_details.strip())
        except Exception as e:  # research is optional: build the plan anyway and tell the user why
            research_error = (
                "Web search limit reached on the AI key, so company research was skipped. "
                "Try again later, or use a key with search quota." if getattr(e, "code", None) == 429
                else "Company research failed this time, so the plan uses general preparation."
            )

    outline_prompt = f"""You are a senior engineer and interview coach.
{ctx.text}
Focus areas: {"; ".join(g.focus)}.

Write:
- headline: one encouraging sentence on their strongest angle for this role.
- plan: cover all {days} days; group days ("Days 3-4") to keep 10 entries or fewer; each entry has 3-5 concrete tasks (topics, number of questions to practise, mock rounds); the last entry is a full mock interview and revision.
- intro: a 60-90 second "Tell me about yourself" script using their real details{f', ending with why {company}' if company else ''}. Never invent facts."""

    company_title = f"{company}-specific questions"
    jobs: list[tuple[str, tuple]] = [(s, (s, FIRST_BATCH, [])) for s in g.focus]
    if research:
        jobs.insert(0, (company_title, (company_title, 12, [], research, sources)))

    with ThreadPoolExecutor(max_workers=min(8, len(jobs) + 2)) as pool:
        outline_f = pool.submit(structured, [{"text": outline_prompt}], PlanOutline, "medium")
        insight_f = pool.submit(_company_insight, company, research, sources) if research else None
        section_fs = [(title, pool.submit(_questions, ctx, *args)) for title, args in jobs]
        outline = outline_f.result()
        sections = []
        for title, f in section_fs:
            try:
                qs = f.result()
            except LLMError:
                qs = []
            if qs:
                sections.append(Section(title=title, why=_why(title, g) if title != company_title
                                        else f"Questions reported for {company}, with sources.", questions=qs))
        insight = insight_f.result() if insight_f else None

    if not sections:
        raise LLMError("Couldn't generate questions this time. Please try again.")
    if research_error:
        insight = CompanyInsight(summary=research_error, rounds=[], sources=[])
    return StudyPlan(headline=outline.headline, plan=outline.plan, intro=outline.intro, sections=sections, company=insight)


def _company_insight(company: str, research: str, sources: dict[str, str]) -> CompanyInsight:
    src = "\n".join(f"- {t}: {u}" for u, t in sources.items())
    prompt = f"""From this web research about how {company} interviews candidates, write:
- summary: 3-5 sentences on their interview process, what they value, and how to stand out.
- rounds: the interview rounds in order, each with a short description.
- sources: the sources you relied on, using only URLs from this list, copied exactly.
If the research is thin, say so in the summary. Don't invent facts.

SOURCES:
{src}

RESEARCH:
{research}"""
    ins = structured([{"text": prompt}], CompanyInsight, "low")
    ins.sources = [s for s in ins.sources if s.url in sources]
    for s in ins.sources:
        s.title = s.title or sources[s.url]
    return ins


def more_questions(req: MoreRequest) -> list[Question]:
    qs = _questions(_Ctx(req.profile, req.goal), req.section, MORE_BATCH, req.existing)
    if not qs:
        raise LLMError("No new questions this time. Try again.")
    return qs


def feedback(req: FeedbackRequest) -> Feedback:
    prompt = f"""You are a friendly but honest interviewer for a {req.role} role. Evaluate the candidate's spoken-style answer.

QUESTION: {req.question}
REFERENCE ANSWER (for your judgement only): {req.model_answer or "none"}
CANDIDATE'S ANSWER: {req.user_answer}

Return: score 1-10 (7+ means interview-ready), verdict (one sentence), strengths (1-3), improve (2-4 specific fixes),
better_answer (a rewritten version of THEIR answer that keeps their facts and voice, fixing the gaps). Don't invent facts about them."""
    return structured([{"text": prompt}], Feedback, "low")


# ---- Learning tools ----

def make_quiz(req: QuizRequest) -> Quiz:
    material = "\n".join(f"- {m}" for m in req.material)
    prompt = f"""Write {req.count} multiple-choice revision questions for a {req.role} candidate on "{req.topic}",
based on this study material:
{material}

Rules: each item has exactly 4 options, one correct (answer_index 0-3, vary its position), plausible wrong options,
and a one or two sentence explanation of why the answer is right. Test understanding, not trivia. No duplicates."""
    quiz = structured([{"text": prompt}], Quiz, "low")
    quiz.items = [i for i in quiz.items if len(i.options) == 4 and 0 <= i.answer_index <= 3]
    # Models tend to put the right answer first, so shuffle the options ourselves.
    for item in quiz.items:
        correct = item.options[item.answer_index]
        random.shuffle(item.options)
        item.answer_index = item.options.index(correct)
    if not quiz.items:
        raise LLMError("Couldn't make a quiz this time. Please try again.")
    return quiz


def mock_report(req: MockRequest) -> MockReport:
    qa = "\n\n".join(
        f"Q{i + 1}: {a.question}\nAnswer ({a.seconds}s): {a.answer.strip() or '[no answer]'}"
        for i, a in enumerate(req.answers)
    )
    prompt = f"""You are an experienced interviewer for a {req.role} role{f' at {req.company}' if req.company else ''}.
Evaluate this mock interview honestly but kindly.

{qa}

Return: overall 0-100 (70+ means likely to pass), verdict (two sentences), strengths (2-4), weak_areas (2-4, specific topics or habits),
next_steps (3 concrete actions), and items: one per question IN THE SAME ORDER with score 0-10 (0 if unanswered) and a one or two sentence comment."""
    rep = structured([{"text": prompt}], MockReport, "low")
    n = len(req.answers)
    rep.items = (rep.items + [MockItem(score=0, comment="Not evaluated.")] * n)[:n]
    return rep


def review_resume(req: ResumeReviewRequest) -> ResumeReview:
    ctx = _Ctx(req.profile, Goal(role=req.role, focus=["x"], company=req.company))
    prompt = f"""You are a senior tech recruiter. Review this candidate's resume content for the target role.
{ctx.text}

Return:
- ats_score 0-100: how well the resume would pass an applicant tracking system for this role (keywords, clarity, measurable impact, structure).
- summary: two sentences.
- strengths: 2-4. issues: 3-6 specific problems.
- missing_keywords: 5-12 skills/terms recruiters search for in this role that are missing (only ones the candidate could honestly add after learning).
- rewrites: 3-5 of their existing experience/project lines rewritten as strong resume bullets (action verb + tech + result). Keep their facts; use "[metric]" where a number is needed. Never invent achievements."""
    return structured([{"text": prompt}], ResumeReview, "low")


# ---- Real interview experiences from the web ----

def _web_gather(company: str, role: str) -> list[dict]:
    """Run several targeted searches in parallel and return unique pages with their text."""
    queries = [
        f"{company} {role} interview questions asked",
        f"{company} {role} interview experience fresher rounds",
        f"{company} coding round questions",
        f"{company} HR interview questions",
    ]
    with ThreadPoolExecutor(max_workers=4) as pool:
        batches = list(pool.map(lambda q: websearch.search(q, websearch.EXPERIENCE_DOMAINS, 5), queries))
    seen, pages = set(), []
    for batch in batches:
        for p in batch:
            if p["url"] not in seen:
                seen.add(p["url"])
                pages.append(p)
    return pages[:18]


def collect_experiences(req: ExperiencesRequest) -> Experiences:
    pages = _web_gather(req.company.strip(), req.role.strip())
    if not pages:
        raise LLMError(f"No interview experiences found online for {req.company}. Try the company's full name.")
    allowed = {p["url"]: p["title"] for p in pages}
    material = "\n\n".join(f"SOURCE {i + 1}: {p['title']}\nURL: {p['url']}\n{p['content']}" for i, p in enumerate(pages))
    prompt = f"""You are an interview coach. Below are web pages where candidates describe their interviews at {req.company}.
Extract what candidates ACTUALLY reported for a {req.role} (or similar entry-level tech) role.

Return:
- summary: 3-5 sentences on the interview process as candidates describe it (difficulty, duration, what matters).
- rounds: the rounds in order, each with a short description (only what the sources say).
- questions: every distinct question candidates reported being asked, aiming for 15-25 when the sources contain that many (go through every source, including lists of questions on a page). For each: q (as reported, cleaned up), round,
  a = a strong model answer the candidate can use (concise; for coding questions explain the approach),
  code/code_lang = a short properly formatted snippet for coding/SQL questions (one statement per line, real newlines, no semicolon-joined lines), else empty,
  source_url = the exact URL of the source it came from (copy from the list).
- tips: 3-6 practical tips from the sources.
- sources: the pages you used (title + exact url).
Only include questions that appear in the sources. Never invent a URL.

{material}"""
    exp = structured([{"text": prompt}], Experiences, "medium")
    exp.company, exp.role = req.company.strip(), req.role.strip()
    exp.questions = [q for q in exp.questions if q.source_url in allowed]  # keep only questions with a real source
    exp.sources = [s for s in exp.sources if s.url in allowed] or [Source(title=t, url=u) for u, t in allowed.items()]
    for s in exp.sources:
        s.title = s.title or allowed[s.url]
    from .db import now
    exp.collected_at = now()
    if not exp.questions:
        raise LLMError(f"Found pages about {req.company}, but no specific questions in them. Try again or check the role name.")
    return exp
