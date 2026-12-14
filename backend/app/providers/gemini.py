"""Google Gemini (free tier key from aistudio.google.com). Search uses Google Search grounding."""
import logging
import os
import time

from google import genai
from google.genai import errors as genai_errors
from google.genai import types

from . import LLMError

log = logging.getLogger("prep.gemini")

def _list(name: str, default: str) -> list[str]:
    return [m.strip() for m in os.getenv(name, default).split(",") if m.strip()]


# Quality models for writing questions and plans, tried in order.
MODELS = _list("GEMINI_MODELS", "gemini-3.5-flash,gemini-3.5-flash-lite,gemini-3.1-flash-lite")
# Fast models for short tasks (resume reading, feedback): effort "low".
FAST_MODELS = _list("GEMINI_FAST_MODELS", "gemini-3.5-flash-lite,gemini-3.1-flash-lite,gemini-3.5-flash")
TIMEOUT_MS = int(os.getenv("GEMINI_TIMEOUT_SECONDS", "75")) * 1000
RETRYABLE = (429, 500, 503, 504)
_client: genai.Client | None = None


def _generate(models: list[str], **kwargs):
    """Go through the models in order; if all are busy, wait briefly and go through them once more.

    Busy spikes on Gemini usually last seconds, and they hit models unevenly, so a short
    second pass across several models recovers most requests.
    """
    last: Exception | None = None
    for attempt in range(2):
        if attempt:
            time.sleep(3)
        for model in models:
            try:
                return _c().models.generate_content(model=model, **kwargs)
            except genai_errors.APIError as e:
                if e.code not in RETRYABLE:
                    raise
                log.warning("Gemini %s returned %s, trying next model", model, e.code)
                last = e
    raise last  # every model failed twice


def _c() -> genai.Client:
    global _client
    if _client is None:
        if not (os.getenv("GEMINI_API_KEY") or os.getenv("GOOGLE_API_KEY")):
            raise LLMError("No Gemini API key. Set GEMINI_API_KEY on the server.")
        # One attempt per model with a hard timeout, so our own fallback runs instead of long SDK retries.
        _client = genai.Client(http_options=types.HttpOptions(
            timeout=TIMEOUT_MS, retry_options=types.HttpRetryOptions(attempts=1)))
    return _client


def _parts(parts: list[dict]) -> list:
    out = []
    for p in parts:
        if "pdf" in p:
            out.append(types.Part.from_bytes(data=p["pdf"], mime_type="application/pdf"))
        else:
            out.append(p["text"])
    return out


def structured(parts: list[dict], schema, effort: str):
    resp = _generate(
        FAST_MODELS if effort == "low" else MODELS,
        contents=_parts(parts),
        config=types.GenerateContentConfig(
            response_mime_type="application/json",
            response_schema=schema,
            max_output_tokens=32000,
        ),
    )
    if resp.parsed is None:
        reason = resp.candidates[0].finish_reason if resp.candidates else "blocked"
        raise LLMError(f"The AI couldn't finish the answer ({reason}). Please try again.")
    return resp.parsed


def search(prompt: str) -> tuple[str, dict[str, str]]:
    resp = _generate(
        MODELS,
        contents=prompt,
        config=types.GenerateContentConfig(tools=[types.Tool(google_search=types.GoogleSearch())]),
    )
    text = resp.text or ""
    cand = resp.candidates[0] if resp.candidates else None
    meta = getattr(cand, "grounding_metadata", None)
    chunks = getattr(meta, "grounding_chunks", None) or []
    urls: list[str] = []
    sources: dict[str, str] = {}
    for chunk in chunks:
        web = getattr(chunk, "web", None)
        uri = (web.uri or "") if web else ""
        urls.append(uri if uri.startswith("https://") else "")
        if urls[-1]:
            sources[uri] = web.title or uri

    # Put "[url]" after each grounded sentence so the plan step knows which source backs which fact.
    # Segment indexes are UTF-8 byte offsets; insert from the end so earlier offsets stay valid.
    raw = text.encode("utf-8")
    supports = getattr(meta, "grounding_supports", None) or []
    for s in sorted(supports, key=lambda s: s.segment.end_index or 0, reverse=True):
        cites = {urls[i] for i in (s.grounding_chunk_indices or []) if i < len(urls) and urls[i]}
        if cites and s.segment.end_index is not None:
            tag = (" " + " ".join(f"[{u}]" for u in sorted(cites))).encode("utf-8")
            raw = raw[: s.segment.end_index] + tag + raw[s.segment.end_index:]
    return raw.decode("utf-8", errors="ignore").strip(), sources
