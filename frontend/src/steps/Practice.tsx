import { useEffect, useState } from "react";
import { getFeedback, listStories } from "../api";
import Icon from "../Icon";
import { MicButton, SpeakButton } from "../speech";
import { DeliveryCard, analyse, isBehavioural, tagsFor } from "../delivery";
import { storyText } from "../views/StoriesPage";
import type { Feedback, Question, Story } from "../types";

interface Props { role: string; questions: Question[]; start: Question | null }

const pickRandom = (qs: Question[], not?: Question) => {
  const pool = qs.length > 1 ? qs.filter((q) => q !== not) : qs;
  return pool[Math.floor(Math.random() * pool.length)] ?? null;
};

/** Mock-interview practice: answer one question, get a score and a better version. */
export default function Practice({ role, questions, start }: Props) {
  const [q, setQ] = useState<Question | null>(start ?? pickRandom(questions));
  const [answer, setAnswer] = useState("");
  const [fb, setFb] = useState<Feedback | null>(null);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState("");
  const [stories, setStories] = useState<Story[]>([]);
  useEffect(() => { listStories().then(setStories).catch(() => undefined); }, []);

  if (!q) return <p className="muted">No questions yet.</p>;

  const next = () => { setQ(pickRandom(questions, q)); setAnswer(""); setFb(null); setError(""); };
  const submit = async () => {
    if (answer.trim().length < 10) return setError("Write a few sentences, as you would say them.");
    setError(""); setBusy(true);
    try { setFb(await getFeedback(role, q.q, q.a, answer.trim())); }
    catch (e) { setError((e as Error).message); }
    finally { setBusy(false); }
  };
  const level = fb ? (fb.score >= 7 ? "good" : fb.score >= 4 ? "mid" : "low") : "";
  const diff = q.difficulty ?? "Medium";

  return (
    <>
      <div className="card">
        <span className={`badge ${diff.toLowerCase()}`}>{diff}</span>
        <p className="pq">{q.q}</p>
        {isBehavioural(q.q) && (() => {
          const want = tagsFor(q.q);
          const ranked = [...stories].sort((a, b) => b.tags.filter((t) => want.includes(t)).length - a.tags.filter((t) => want.includes(t)).length);
          return (
            <div className="story-hint">
              <div className="sh-head"><Icon name="doc" size={15} /><b>Use one of your STAR stories</b>{want.length > 0 && <span className="muted">fits: {want.join(", ")}</span>}</div>
              {ranked.length === 0 ? (
                <p className="muted">No stories yet. <a href="#/stories">Write a few STAR stories</a> once and reuse them for questions like this.</p>
              ) : (
                <div className="sh-list">
                  {ranked.slice(0, 3).map((s) => (
                    <button key={s.id} className="sh-item" onClick={() => setAnswer(storyText(s))} title="Put this story into your answer to adapt">
                      <span><b>{s.title}</b><span className="muted">{s.tags.join(" · ")}</span></span><Icon name="arrowRight" size={15} />
                    </button>
                  ))}
                </div>
              )}
            </div>
          );
        })()}
        <label htmlFor="ans">Your answer</label>
        <textarea id="ans" value={answer} onChange={(e) => setAnswer(e.target.value)} placeholder="Type your answer as you'd say it…" rows={7} disabled={busy} />
        <div className="tools">
          <MicButton value={answer} onChange={setAnswer} disabled={busy} />
          <SpeakButton text={q.q} />
          <span className="muted">{answer.trim() ? answer.trim().split(/\s+/).length : 0} words · aim for 80–200</span>
        </div>
        {error && <div className="alert" role="alert"><Icon name="alert" size={16} />{error}</div>}
        <div className="actions">
          <button className="btn" onClick={next} disabled={busy}><Icon name="refresh" size={16} />Another question</button>
          <button className="btn primary" onClick={submit} disabled={busy}>
            {busy ? <><div className="spin" style={{ width: 16, height: 16, borderTopColor: "#fff" }} />Checking…</> : <>Get feedback<Icon name="arrowRight" size={16} /></>}
          </button>
        </div>
      </div>

      <DeliveryCard d={analyse(answer, q.q)} />
      {fb && (
        <div className="card">
          <div className={`score ${level}`}>
            <div className="val">{fb.score}<small>/10</small></div>
            <p>{fb.verdict}</p>
          </div>
          <div className="fbgrid">
            <div>
              <div className="qlabel" style={{ color: "var(--ok)" }}>What worked</div>
              <ul>{fb.strengths.map((s, i) => <li key={i}>{s}</li>)}</ul>
            </div>
            <div>
              <div className="qlabel" style={{ color: "var(--warn)" }}>Improve</div>
              <ul>{fb.improve.map((s, i) => <li key={i}>{s}</li>)}</ul>
            </div>
          </div>
          <div className="qlabel" style={{ marginTop: 18 }}>Stronger version of your answer</div>
          <div className="script">{fb.better_answer}</div>
          <div className="actions"><span /><button className="btn primary" onClick={next}>Next question<Icon name="arrowRight" size={16} /></button></div>
        </div>
      )}
    </>
  );
}
