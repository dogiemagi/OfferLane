# Interview prep coach

Upload a resume → check the extracted details → choose a goal → get a personal interview study plan.

- **Frontend:** React 19 + TypeScript + Vite (`frontend/`)
- **Backend:** FastAPI (`backend/`)
- **AI:** Google Gemini by default (free-tier key), or Anthropic Claude. Switch with `LLM_PROVIDER` in `backend/.env`; each provider is one file in `backend/app/providers/`. PDFs go to the model directly, so scanned resumes work without a separate PDF parser. Responses use structured outputs (Pydantic models), so the frontend always gets valid JSON.

## Run it locally

You need Python 3.10+ and Node 20+.

**1. API key:** get a free Gemini key at https://aistudio.google.com/apikey, then copy `backend/.env.example` to `backend/.env` and set `GEMINI_API_KEY`.

**2. Backend** (terminal 1):

```powershell
cd backend
python -m venv .venv
.venv\Scripts\Activate.ps1
pip install -r requirements.txt
uvicorn app.main:app --reload --port 8010
```

**3. Frontend** (terminal 2):

```powershell
cd frontend
npm install
npm run dev
```

Open http://localhost:5173.

## API

| Method | Path | Body | Returns |
|---|---|---|---|
| POST | `/api/resume` | multipart `file` (.pdf/.txt/.md, ≤ 5 MB) | extracted profile + suggested role |
| POST | `/api/plan` | `{ profile, goal }` | day plan, tailored Q&A, intro script |
| POST | `/api/more` | `{ profile, goal, section, existing }` | 10 more questions for a section |
| POST | `/api/feedback` | `{ role, question, model_answer, user_answer }` | score, strengths, fixes, better answer |
| POST | `/api/quiz` | `{ role, topic, material, count }` | multiple-choice revision quiz |
| POST | `/api/mock-report` | `{ role, company, answers }` | mock interview report with per-question scores |
| POST | `/api/resume-review` | `{ profile, role, company }` | ATS score, missing keywords, bullet rewrites |
| GET | `/api/health` | – | `{ ok: true }` |

## Accounts and saved data

- Email + password sign-up and login. Passwords are hashed with scrypt; sessions are random tokens stored hashed in the database and sent in an HttpOnly cookie (30 days).
- Every AI endpoint requires login, so strangers can't spend your API quota.
- Data lives in SQLite at `backend/data/app.db` (git-ignored, created on first run): users, plans (profile, goal, questions, progress, resume review), mock interview history and daily activity for the streak.
- Account endpoints: `POST /api/auth/register`, `POST /api/auth/login`, `POST /api/auth/logout`, `GET/PATCH/DELETE /api/me`, `POST /api/me/password`.
- Plan endpoints: `GET/POST /api/plans`, `GET/PATCH/DELETE /api/plans/{id}`, `POST /api/mocks`, `GET /api/stats`.
- In production, serve over HTTPS and set `COOKIE_SECURE=true`. For more than one server process, move to Postgres.

## AI coach (agent)

Each plan has an **Ask your coach** chat backed by a small tool-using agent in `backend/app/agent.py`. No agent framework: it's a hand-written loop over Gemini function calling (max 6 steps), and the model decides which tools to call:

| Tool | What it does |
|---|---|
| `get_plan_overview` | Reads the candidate's profile, goal, sections, progress and day plan |
| `search_plan_questions` | Finds questions already in the plan on a topic |
| `get_weak_areas` | Least-ready sections plus weak areas from recent mock interviews |
| `web_search` | Tavily search; the reply cites the URLs it used |
| `add_questions` | Generates new questions (with code where relevant) and saves them to the plan |

Every tool call is shown in the chat ("Searched the web · 5 results", "Added questions · 5 to SQL"). Tools only touch the signed-in user's own plan. Endpoint: `POST /api/plans/{id}/chat` with `{ messages: [{role, text}] }`.

## Tests and CI

```powershell
cd backend
pip install -r requirements-dev.txt
pytest -q
```

The suite (`backend/tests`) uses a throwaway database and fake AI responses, so it needs no keys or network. It covers accounts, plan ownership, stories, share links, rate limits, and the AI safety filters (made-up source links dropped, quiz answers shuffled, duplicate questions removed). GitHub Actions (`.github/workflows/ci.yml`) runs it plus a type-checked frontend build on every push and pull request.

## Rate limits

In-memory per-user and per-IP limits (`backend/app/ratelimit.py`): login 10 per 10 minutes per IP, sign-up 5 per hour per IP, plan generation 5 per hour, web collection 10 per hour, other AI calls 10–40 per 10 minutes, and 120 AI calls per user per hour overall. Set `RATE_LIMITS=off` to disable locally. Use Redis-backed counters if you run several server processes.

## Shareable progress report

From a plan's sidebar, **Share progress** creates a private, unguessable link (`#/r/<token>`) that anyone can open without logging in. It shows the first name, role, day of the plan, readiness by area, mock scores and number of STAR stories, never the resume, answers or email. Turn it off any time; the old link stops working immediately.

## STAR story bank

**My stories** (top nav) keeps reusable Situation / Task / Action / Result stories per user, shared across all plans.

- Describe what happened in a few lines and the AI shapes it into a STAR story without inventing facts; missing details are marked `[add: ...]` and listed.
- "Polish with AI" tightens an existing story. Tags (Teamwork, Conflict, Deadline, …) and a coverage panel show which behavioural question types you can answer.
- In Answer practice, behavioural questions suggest your best-matching stories and can drop one into your answer.
- The coach can read your stories (`get_my_stories` tool) to recommend which one fits a question.
- Endpoints: `GET/POST /api/stories`, `PUT/DELETE /api/stories/{id}`, `POST /api/stories/draft`.

## Spaced-repetition flashcards

Flashcards open on **Due today** (up to 20 cards). Grade each card after revealing it: "Knew it" moves it up a Leitner box (back in 1, 3, 7 or 16 days), "Missed it" sends it back to box 1 and repeats it today. The schedule is saved with the plan (`plan.srs`).

## Learning tools

- **Mock interview:** 3, 5 or 8 questions mixed from every area, easy to hard, with a timer, read-aloud and a scored report.
- **Answer practice:** answer any question and get a score out of 10 plus a stronger version of your answer.
- **Flashcards & quiz:** flip cards with key points (Space to flip, arrows to move), and generated multiple-choice quizzes.
- **Resume review:** ATS-style score, missing keywords and rewritten bullets for the target role.
- **Voice:** "Speak" buttons use the browser's speech recognition (Chrome, Edge, Safari); "Listen" reads questions aloud. Both run in the browser; no audio is sent to the server.

Interactive docs: http://localhost:8010/docs

## Company-specific questions

If the user enters a company, the backend first runs a research call with the model's web search (Google Search grounding for Gemini, the web search tool for Claude) (`research_company` in `backend/app/llm.py`): interview rounds, questions candidates reported, values and tech stack. The plan then gets a "<Company>-specific questions" section and a company tab, with a source link on each reported question.

Links are safe to show: the backend keeps only URLs the search tool actually returned and drops any link the model wrote itself (`_keep_real_links`). Gemini grounding is included in the free tier with daily limits; Claude web search must be enabled in the Claude Console.

## Design choices

- **Four steps, one decision per screen**, so it doesn't overwhelm users.
- **The user checks the extracted resume details** before anything is generated: wrong input means a useless plan.
- **No invented facts:** the prompt tells Claude to write `[your number]` wherever a metric is needed.
- **No database yet:** profile, plan and progress live in the browser's localStorage. Add one when you add accounts.
- Set `GEMINI_MODEL` / `CLAUDE_MODEL` to change the model. Prompts live in `backend/app/llm.py`.

## Next steps when going to production

Auth and per-user storage (e.g. Postgres), rate limiting per user, serving the built frontend from the backend or a CDN, and an evaluation set of sample resumes to check plan quality when prompts change.


