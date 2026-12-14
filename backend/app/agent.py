"""OfferLane Coach: a small tool-using agent on Gemini function calling, no framework.

The loop: send the conversation plus tool definitions -> if the model asks for tools, run them
against the user's own plan and send the results back -> repeat until it answers in text
(capped at MAX_STEPS). Every tool call is returned to the UI so the user sees what it did.
"""
import json
from dataclasses import dataclass, field

from google.genai import types

from . import websearch
from .db import j, now, touch_activity, tx, unj
from .llm import _Ctx, _questions
from .providers import PROVIDER, LLMError
from .schemas import Goal, Profile, StudyPlan

MAX_STEPS = 6

SYSTEM = """You are OfferLane Coach, a friendly, practical interview coach for freshers and early-career candidates.
You are working inside the candidate's saved prep plan and can use tools on it.

How to work:
- Use tools whenever they help: look at the plan before giving advice about it, check weak areas before suggesting what to study,
  search the web for company-specific or recent facts, and add questions when the candidate asks for more practice.
- Never invent company facts or interview questions you claim were "reported"; for those, use web_search and cite the URLs it returns.
- Keep answers short and actionable: a few sentences or a tight list. Use the candidate's real projects and skills.
- If you add questions, say how many and to which section.
- Plain text only: no emoji or decorative symbols.
- Today is {today}."""


def _tool(name: str, description: str, props: dict, required: list[str]) -> types.FunctionDeclaration:
    return types.FunctionDeclaration(name=name, description=description, parameters_json_schema={
        "type": "object", "properties": props, "required": required})


TOOLS = [
    _tool("get_plan_overview", "Get the candidate's profile, target role/company, interview timeline, question sections with counts, progress, and the day-by-day plan titles.", {}, []),
    _tool("search_plan_questions", "Find questions already in the plan that match a topic or keyword. Returns question text, section, difficulty and whether the candidate marked it ready.",
          {"query": {"type": "string", "description": "Topic or keyword, e.g. 'SQL joins' or 'tell me about yourself'"}}, ["query"]),
    _tool("get_weak_areas", "Find what the candidate should work on: sections with the lowest share of questions marked ready, plus weak areas from their recent mock interviews.", {}, []),
    _tool("web_search", "Search the web (interview-experience sites and others) for current, factual information such as a company's interview process or questions candidates reported. Returns titles, URLs and text excerpts.",
          {"query": {"type": "string", "description": "Search query, e.g. 'Zoho fresher interview rounds 2026'"}}, ["query"]),
    _tool("get_my_stories", "List the candidate's saved STAR stories (title, tags, and the full Situation/Task/Action/Result). Use for behavioural questions, to suggest which story fits, or to help improve a story.", {}, []),
    _tool("add_questions", "Generate new interview questions with model answers (and code for technical ones) and add them to the plan. Use when the candidate asks for more practice on a topic.",
          {"section": {"type": "string", "description": "Existing section title to add to, or a new section name such as 'Coding and DSA' or 'System design basics'"},
           "topic": {"type": "string", "description": "Optional focus, e.g. 'binary trees' or 'behavioural conflict questions'"},
           "count": {"type": "integer", "description": "How many questions, 3-10", "minimum": 3, "maximum": 10}}, ["section"]),
]


@dataclass
class Run:
    user_id: int
    plan_id: int
    steps: list[dict] = field(default_factory=list)
    sources: dict[str, str] = field(default_factory=dict)
    plan_changed: bool = False


def _load(run: Run) -> tuple[Profile, Goal, StudyPlan, dict]:
    with tx() as con:
        row = con.execute("SELECT profile, goal, plan, done FROM plans WHERE id = ? AND user_id = ?", (run.plan_id, run.user_id)).fetchone()
    if not row:
        raise LLMError("Plan not found.")
    return (Profile(**unj(row["profile"])), Goal(**unj(row["goal"])), StudyPlan(**unj(row["plan"])), unj(row["done"]) or {})


# ---- tool implementations (each returns a small JSON-able dict) ----

def t_overview(run: Run, **_):
    p, g, plan, done = _load(run)
    total = sum(len(s.questions) for s in plan.sections)
    return {
        "candidate": {"name": p.name, "level": p.level, "skills": p.skills, "experience": p.experience, "projects": p.projects},
        "goal": {"role": g.role, "company": g.company, "interview_in": g.timeline},
        "progress": {"ready": sum(1 for v in done.values() if v), "total": total},
        "sections": [{"title": s.title, "questions": len(s.questions),
                      "ready": sum(1 for qi in range(len(s.questions)) if done.get(f"{si}-{qi}"))} for si, s in enumerate(plan.sections)],
        "day_plan": [f"{d.day}: {d.focus}" for d in plan.plan],
        "has_collected_experiences": bool(plan.experiences),
    }


def t_search_plan(run: Run, query: str = "", **_):
    _, _, plan, done = _load(run)
    words = [w for w in query.lower().split() if len(w) > 2] or [query.lower()]
    hits = []
    for si, s in enumerate(plan.sections):
        for qi, q in enumerate(s.questions):
            text = (q.q + " " + q.a).lower()
            score = sum(w in text for w in words)
            if score:
                hits.append((score, {"section": s.title, "question": q.q, "difficulty": q.difficulty,
                                     "ready": bool(done.get(f"{si}-{qi}")), "answer_preview": q.a[:220]}))
    hits.sort(key=lambda h: -h[0])
    return {"matches": [h[1] for h in hits[:8]], "count": len(hits)}


def t_weak(run: Run, **_):
    _, _, plan, done = _load(run)
    secs = []
    for si, s in enumerate(plan.sections):
        n = len(s.questions)
        r = sum(1 for qi in range(n) if done.get(f"{si}-{qi}"))
        secs.append({"section": s.title, "ready": r, "total": n, "pct": round(100 * r / n) if n else 0})
    secs.sort(key=lambda x: x["pct"])
    with tx() as con:
        rows = con.execute("SELECT overall, data, created_at FROM mocks WHERE user_id = ? ORDER BY created_at DESC LIMIT 3", (run.user_id,)).fetchall()
    mocks = [{"score": r["overall"], "date": r["created_at"][:10], "weak_areas": (unj(r["data"]) or {}).get("report", {}).get("weak_areas", [])} for r in rows]
    return {"sections_by_readiness": secs, "recent_mock_interviews": mocks}


def t_web(run: Run, query: str = "", **_):
    if not websearch.available():
        return {"error": "Web search is not configured on this server (no TAVILY_API_KEY). Tell the candidate you can't search right now."}
    pages = websearch.search(query, None, 5)
    for p in pages:
        run.sources[p["url"]] = p["title"]
    return {"results": [{"title": p["title"], "url": p["url"], "excerpt": p["content"][:900]} for p in pages]}


def t_add(run: Run, section: str = "", topic: str = "", count: int = 5, **_):
    p, g, plan, _ = _load(run)
    count = max(3, min(10, int(count or 5)))
    target = next((s for s in plan.sections if s.title.lower() == section.lower()), None)
    title = target.title if target else (section.strip() or "Extra practice")
    existing = [q.q for q in target.questions] if target else []
    label = f"{title}: {topic}" if topic else title
    new = _questions(_Ctx(p, g), label, count, existing)
    if not new:
        return {"added": 0}
    if target:
        target.questions.extend(new)
    else:
        from .schemas import Section
        plan.sections.append(Section(title=title, why=f"Added by your coach{f' on {topic}' if topic else ''}.", questions=new))
    with tx() as con:
        con.execute("UPDATE plans SET plan = ?, updated_at = ? WHERE id = ? AND user_id = ?",
                    (j(plan.model_dump()), now(), run.plan_id, run.user_id))
        touch_activity(con, run.user_id)
    run.plan_changed = True
    return {"added": len(new), "section": title, "examples": [q.q for q in new[:3]]}


def t_stories(run: Run, **_):
    from .stories import user_stories
    items = user_stories(run.user_id)
    if not items:
        return {"stories": [], "note": "No saved stories yet. Suggest the candidate creates some on the My stories page."}
    return {"stories": [{"title": s.title, "tags": s.tags, "situation": s.situation, "task": s.task, "action": s.action, "result": s.result} for s in items[:12]]}


IMPL = {"get_my_stories": t_stories, "get_plan_overview": t_overview, "search_plan_questions": t_search_plan, "get_weak_areas": t_weak,
        "web_search": t_web, "add_questions": t_add}
LABEL = {"get_my_stories": "Read your STAR stories", "get_plan_overview": "Read your plan", "search_plan_questions": "Searched your questions",
         "get_weak_areas": "Checked your weak areas", "web_search": "Searched the web", "add_questions": "Added questions"}


def _summary(name: str, args: dict, result: dict) -> str:
    if "error" in result:
        return result["error"]
    if name == "web_search":
        return f'"{args.get("query", "")}" · {len(result.get("results", []))} results'
    if name == "search_plan_questions":
        return f'"{args.get("query", "")}" · {result.get("count", 0)} matches'
    if name == "add_questions":
        return f'{result.get("added", 0)} to {result.get("section", "")}'
    if name == "get_weak_areas":
        low = result.get("sections_by_readiness", [])[:1]
        return f'Lowest: {low[0]["section"]} ({low[0]["pct"]}% ready)' if low else "No data yet"
    if name == "get_my_stories":
        return f'{len(result.get("stories", []))} stories'
    if name == "get_plan_overview":
        pr = result.get("progress", {})
        return f'{pr.get("ready", 0)} of {pr.get("total", 0)} questions ready'
    return ""


def chat(user_id: int, plan_id: int, messages: list[dict]) -> dict:
    if PROVIDER != "gemini":
        raise LLMError("The coach currently runs on Gemini. Set LLM_PROVIDER=gemini.")
    from .providers.gemini import MODELS, _generate  # one-attempt-per-model with fallback

    run = Run(user_id, plan_id)
    _load(run)  # 404 early if the plan isn't the user's
    contents: list = [types.Content(role="user" if m["role"] == "user" else "model", parts=[types.Part(text=m["text"])])
                      for m in messages[-12:]]
    config = types.GenerateContentConfig(
        system_instruction=SYSTEM.format(today=now()[:10]),
        tools=[types.Tool(function_declarations=TOOLS)],
        automatic_function_calling=types.AutomaticFunctionCallingConfig(disable=True),
    )
    for _ in range(MAX_STEPS):
        resp = _generate(MODELS, contents=contents, config=config)
        calls = resp.function_calls or []
        if not calls:
            text = (resp.text or "").strip() or "I couldn't come up with an answer. Could you rephrase?"
            return {"reply": text, "steps": run.steps, "plan_changed": run.plan_changed,
                    "sources": [{"title": t, "url": u} for u, t in run.sources.items()]}
        contents.append(resp.candidates[0].content)  # keep the model turn intact (incl. thought signatures)
        parts = []
        for call in calls:
            args = dict(call.args or {})
            fn = IMPL.get(call.name)
            try:
                result = fn(run, **args) if fn else {"error": f"Unknown tool {call.name}"}
            except LLMError as e:
                result = {"error": str(e)}
            except Exception:
                result = {"error": "The tool failed. Continue without it."}
            run.steps.append({"tool": call.name, "label": LABEL.get(call.name, call.name), "detail": _summary(call.name, args, result)})
            parts.append(types.Part.from_function_response(name=call.name, response={"result": json.loads(json.dumps(result, default=str))}))
        contents.append(types.Content(role="user", parts=parts))
    return {"reply": "I took several steps but didn't finish. Try asking a narrower question.", "steps": run.steps,
            "plan_changed": run.plan_changed, "sources": [{"title": t, "url": u} for u, t in run.sources.items()]}
