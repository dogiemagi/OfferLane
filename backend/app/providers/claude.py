"""Anthropic Claude. Uses ANTHROPIC_API_KEY or an `ant auth login` profile."""
import base64
import os

import anthropic

from . import LLMError

MODEL = os.getenv("CLAUDE_MODEL", "claude-opus-5-5")
FALLBACK_BETA = "server-side-fallback-2026-07-01"
WEB_SEARCH = {"type": "web_search_20260318", "name": "web_search", "max_uses": 6}
client = anthropic.Anthropic()


def _content(parts: list[dict]) -> list:
    out = []
    for p in parts:
        if "pdf" in p:
            out.append({"type": "document", "source": {"type": "base64", "media_type": "application/pdf",
                                                        "data": base64.standard_b64encode(p["pdf"]).decode()}})
        else:
            out.append({"type": "text", "text": p["text"]})
    return out


def structured(parts: list[dict], schema, effort: str):
    with client.beta.messages.stream(
        model=MODEL, max_tokens=32000, betas=[FALLBACK_BETA], fallbacks="default",
        output_config={"effort": effort}, output_format=schema,
        messages=[{"role": "user", "content": _content(parts)}],
    ) as stream:
        msg = stream.get_final_message()
    if msg.stop_reason == "refusal":
        raise LLMError("The request was declined. Try a different resume.")
    if msg.stop_reason == "max_tokens" or msg.parsed_output is None:
        raise LLMError("The answer was incomplete. Please try again.")
    return msg.parsed_output


def search(prompt: str) -> tuple[str, dict[str, str]]:
    messages: list = [{"role": "user", "content": prompt}]
    sources: dict[str, str] = {}
    for _ in range(5):  # resume paused server-tool turns, capped
        with client.beta.messages.stream(
            model=MODEL, max_tokens=16000, betas=[FALLBACK_BETA], fallbacks="default",
            output_config={"effort": "low"}, tools=[WEB_SEARCH], messages=messages,
        ) as stream:
            msg = stream.get_final_message()
        for block in msg.content:
            if block.type == "web_search_tool_result" and isinstance(block.content, list):
                for r in block.content:
                    if getattr(r, "url", "").startswith("https://"):
                        sources[r.url] = getattr(r, "title", "") or r.url
        if msg.stop_reason != "pause_turn":
            break
        messages.append({"role": "assistant", "content": msg.content})
    if msg.stop_reason == "refusal":
        return "", {}
    return "\n".join(b.text for b in msg.content if b.type == "text").strip(), sources
