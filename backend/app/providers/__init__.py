"""Pick the AI provider with LLM_PROVIDER=gemini (default, free tier) or claude.

Every provider exposes the same two functions:
  structured(parts, schema, effort) -> instance of the Pydantic `schema`
  search(prompt) -> (findings text, {url: title}) using real web search results
`parts` is a list of {"pdf": bytes} or {"text": str}.
"""
import os


class LLMError(Exception):
    """The model couldn't produce a usable answer (shown to the user as-is)."""


PROVIDER = os.getenv("LLM_PROVIDER", "gemini").lower()

if PROVIDER == "claude":
    from .claude import search, structured  # noqa: E402,F401
elif PROVIDER == "gemini":
    from .gemini import search, structured  # noqa: E402,F401
else:
    raise RuntimeError(f"Unknown LLM_PROVIDER '{PROVIDER}'. Use 'gemini' or 'claude'.")
