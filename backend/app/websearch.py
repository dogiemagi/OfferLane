"""Web search for real interview experiences.

Uses Tavily (https://tavily.com, free tier ~1,000 searches/month): it returns real page URLs plus
the relevant text from each page, so the AI can summarise what candidates actually reported and
cite where it came from. Set TAVILY_API_KEY in backend/.env. Stdlib only (no extra dependency).
"""
import json
import os
import urllib.error
import urllib.request

from .providers import LLMError

TAVILY_URL = "https://api.tavily.com/search"

# Sites where candidates post interview questions and experiences.
EXPERIENCE_DOMAINS = [
    "glassdoor.co.in", "glassdoor.com", "ambitionbox.com", "geeksforgeeks.org",
    "leetcode.com", "reddit.com", "prepinsta.com", "naukri.com", "interviewbit.com",
]


def available() -> bool:
    return bool(os.getenv("TAVILY_API_KEY"))


def search(query: str, domains: list[str] | None = None, max_results: int = 6) -> list[dict]:
    """Return [{title, url, content}] for one query. Raises LLMError with a clear message on failure."""
    key = os.getenv("TAVILY_API_KEY")
    if not key:
        raise LLMError("Web search isn't set up. Add a free TAVILY_API_KEY to backend/.env (tavily.com) and restart the server.")
    body = {"query": query, "search_depth": "advanced", "max_results": max_results, "include_answer": False}
    if domains:
        body["include_domains"] = domains
    req = urllib.request.Request(
        TAVILY_URL, data=json.dumps(body).encode(), method="POST",
        headers={"Content-Type": "application/json", "Authorization": f"Bearer {key}"},
    )
    try:
        with urllib.request.urlopen(req, timeout=30) as resp:
            data = json.loads(resp.read().decode())
    except urllib.error.HTTPError as e:
        if e.code in (401, 403):
            raise LLMError("The Tavily API key is invalid. Check TAVILY_API_KEY in backend/.env.") from e
        if e.code == 429:
            raise LLMError("Web search limit reached for this month on the Tavily key.") from e
        raise LLMError("Web search failed. Please try again.") from e
    except (urllib.error.URLError, TimeoutError) as e:
        raise LLMError("Couldn't reach the web search service.") from e
    out = []
    for r in data.get("results", []):
        url = r.get("url") or ""
        if url.startswith("https://") and r.get("content"):
            out.append({"title": r.get("title") or url, "url": url, "content": r["content"][:2500]})
    return out
