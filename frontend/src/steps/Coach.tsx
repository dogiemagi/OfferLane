import { useEffect, useRef, useState } from "react";
import { coachChat, type CoachReply } from "../api";
import Icon from "../Icon";
import { MicButton } from "../speech";
import { safeUrl } from "../types";

type Msg = { role: "user" | "assistant"; text: string; steps?: CoachReply["steps"]; sources?: CoachReply["sources"] };

const SUGGESTIONS = [
  "What should I focus on this week?",
  "Quiz me on my weakest area",
  "Add 5 SQL questions with answers",
  "How does my target company interview freshers? Cite sources.",
  "How should I explain my main project?",
];
const host = (u: string) => { try { return new URL(u).hostname.replace(/^www\./, ""); } catch { return u; } };

/** Minimal, safe Markdown for coach replies: **bold**, `code`, bullet and numbered lists, paragraphs. No HTML is injected. */
function inline(text: string) {
  return text.split(/(\*\*[^*]+\*\*|`[^`]+`)/g).map((part, i) =>
    part.startsWith("**") && part.endsWith("**") ? <b key={i}>{part.slice(2, -2)}</b>
      : part.startsWith("`") && part.endsWith("`") ? <code key={i}>{part.slice(1, -1)}</code>
        : part);
}
/** AI replies are shown without emoji, to keep the UI consistent with its icon set. */
const EMOJI = /[\u{1F300}-\u{1FAFF}\u{2600}-\u{27BF}\u{1F000}-\u{1F2FF}\u{FE0F}\u{200D}]/gu;

function Markdown({ text: raw }: { text: string }) {
  const text = raw.replace(EMOJI, "").replace(/[ \t]{2,}/g, " ");
  const blocks: React.ReactNode[] = [];
  let list: { ordered: boolean; items: string[] } | null = null;
  const flush = () => {
    if (!list) return;
    const items = list.items.map((it, i) => <li key={i}>{inline(it)}</li>);
    blocks.push(list.ordered ? <ol key={blocks.length}>{items}</ol> : <ul key={blocks.length}>{items}</ul>);
    list = null;
  };
  for (const raw of text.split("\n")) {
    const line = raw.trimEnd();
    const b = line.match(/^\s*[-*•]\s+(.*)/), n = line.match(/^\s*\d+[.)]\s+(.*)/);
    if (b || n) {
      const ordered = !!n;
      if (!list || list.ordered !== ordered) { flush(); list = { ordered, items: [] }; }
      list.items.push((b || n)![1]);
    } else if (!line.trim()) { flush(); }
    else { flush(); blocks.push(<p key={blocks.length}>{inline(line.replace(/^#+\s*/, ""))}</p>); }
  }
  flush();
  return <div className="md">{blocks}</div>;
}

export default function Coach({ planId, storageKey, onPlanChanged }: { planId: number; storageKey: string; onPlanChanged: () => void }) {
  const [msgs, setMsgs] = useState<Msg[]>(() => {
    try { return JSON.parse(localStorage.getItem(storageKey) || "[]"); } catch { return []; }
  });
  const [text, setText] = useState("");
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState("");
  const end = useRef<HTMLDivElement>(null);

  useEffect(() => { try { localStorage.setItem(storageKey, JSON.stringify(msgs.slice(-40))); } catch { /* ignore */ } }, [msgs, storageKey]);
  useEffect(() => { end.current?.scrollIntoView({ behavior: "smooth", block: "end" }); }, [msgs, busy]);

  const send = async (q: string) => {
    const question = q.trim();
    if (!question || busy) return;
    const next: Msg[] = [...msgs, { role: "user", text: question }];
    setMsgs(next); setText(""); setError(""); setBusy(true);
    try {
      const r = await coachChat(planId, next.map(({ role, text }) => ({ role, text })));
      setMsgs([...next, { role: "assistant", text: r.reply, steps: r.steps, sources: r.sources }]);
      if (r.plan_changed) onPlanChanged();
    } catch (e) {
      setError((e as Error).message);
    } finally {
      setBusy(false);
    }
  };

  return (
    <div className="coach card">
      <div className="chat">
        {msgs.length === 0 && (
          <div className="chat-empty">
            <div className="drop-ico"><Icon name="sparkle" size={24} /></div>
            <h3>Ask your coach anything</h3>
            <p className="muted">It can read your plan, check your weak areas, search the web for company facts and add new practice questions for you.</p>
            <div className="sugg">{SUGGESTIONS.map((s) => <button key={s} className="chip plain" onClick={() => send(s)}>{s}</button>)}</div>
          </div>
        )}
        {msgs.map((m, i) => (
          <div key={i} className={"msg " + m.role}>
            {m.role === "assistant" && <span className="bot"><Icon name="sparkle" size={14} /></span>}
            <div className="bubble">
              {m.steps && m.steps.length > 0 && (
                <div className="steps-trace">
                  {m.steps.map((s, k) => (
                    <div key={k} className="trace"><Icon name={s.tool === "web_search" ? "search" : s.tool === "add_questions" ? "plus" : "check"} size={13} /><b>{s.label}</b><span>{s.detail}</span></div>
                  ))}
                </div>
              )}
              {m.role === "assistant" ? <Markdown text={m.text} /> : <p>{m.text}</p>}
              {m.sources && m.sources.length > 0 && (
                <div className="msg-src">
                  <span className="qlabel">Sources</span>
                  {m.sources.filter((s) => safeUrl(s.url)).map((s) => (
                    <a key={s.url} href={s.url} target="_blank" rel="noopener noreferrer"><Icon name="link" size={12} />{host(s.url)}</a>
                  ))}
                </div>
              )}
            </div>
          </div>
        ))}
        {busy && (
          <div className="msg assistant"><span className="bot"><Icon name="sparkle" size={14} /></span>
            <div className="bubble thinking"><span className="dots"><i /><i /><i /></span>Thinking and using tools…</div>
          </div>
        )}
        <div ref={end} />
      </div>

      {error && <div className="alert" role="alert"><Icon name="alert" size={16} />{error}</div>}
      <form className="composer" onSubmit={(e) => { e.preventDefault(); send(text); }}>
        <textarea value={text} onChange={(e) => setText(e.target.value)} rows={2} placeholder="Ask your coach…" disabled={busy}
          onKeyDown={(e) => { if (e.key === "Enter" && !e.shiftKey) { e.preventDefault(); send(text); } }} aria-label="Message your coach" />
        <div className="composer-tools">
          <MicButton value={text} onChange={setText} disabled={busy} />
          {msgs.length > 0 && <button type="button" className="btn ghost sm" onClick={() => setMsgs([])} disabled={busy}>Clear chat</button>}
          <button className="btn primary" disabled={busy || !text.trim()}>Send<Icon name="arrowRight" size={16} /></button>
        </div>
      </form>
    </div>
  );
}
