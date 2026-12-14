import { useEffect, useState } from "react";
import { makeQuiz } from "../api";
import Icon from "../Icon";
import type { QuizItem, StudyPlan } from "../types";

interface Props {
  plan: StudyPlan;
  role: string;
  done: Record<string, boolean>;
  setDone: (d: Record<string, boolean>) => void;
  setPlan: (p: StudyPlan) => void;
}

/* Spaced repetition (Leitner boxes): a card you know moves up a box and comes back later;
   a card you miss drops to box 1 and comes back in this session. */
const INTERVAL = [0, 1, 3, 7, 16]; // days until next review for boxes 1..5
const localDay = (d = new Date()) => `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, "0")}-${String(d.getDate()).padStart(2, "0")}`;
const addDays = (n: number) => { const d = new Date(); d.setDate(d.getDate() + n); return localDay(d); };

export function dueCards(plan: StudyPlan) {
  const today = localDay(), srs = plan.srs ?? {};
  return plan.sections.flatMap((s, si) => s.questions.map((q, qi) => ({ q, id: `${si}-${qi}`, section: s.title })))
    .filter((c) => !srs[c.id] || srs[c.id].due <= today);
}

function DueReview({ plan, setPlan, done, setDone }: { plan: StudyPlan; setPlan: Props["setPlan"]; done: Props["done"]; setDone: Props["setDone"] }) {
  const [queue, setQueue] = useState(() => dueCards(plan).slice(0, 20));
  const [flip, setFlip] = useState(false);
  const [reviewed, setReviewed] = useState(0);
  const c = queue[0];
  const srs = plan.srs ?? {};

  const grade = (knew: boolean) => {
    const box = knew ? Math.min(5, (srs[c.id]?.box ?? 0) + 1) : 1;
    const due = knew ? addDays(INTERVAL[box - 1] || 1) : localDay();
    setPlan({ ...plan, srs: { ...srs, [c.id]: { box, due } } });
    if (knew && box >= 3) setDone({ ...done, [c.id]: true });
    setQueue((qs) => (knew ? qs.slice(1) : [...qs.slice(1), qs[0]]));
    setFlip(false); setReviewed((n) => n + 1);
  };

  if (!c) {
    const next = Object.values(srs).map((x) => x.due).filter((d) => d > localDay()).sort()[0];
    return (
      <div className="center-box">
        <div className="drop-ico"><Icon name="check" size={24} /></div>
        <h3>{reviewed ? "All done for today" : "Nothing due right now"}</h3>
        <p className="muted">{reviewed ? `You reviewed ${reviewed} cards. ` : ""}{next ? `Next cards are due on ${new Date(next + "T00:00").toLocaleDateString(undefined, { weekday: "long", day: "numeric", month: "short" })}.` : "Come back tomorrow."}</p>
      </div>
    );
  }
  const box = srs[c.id]?.box;
  return (
    <>
      <div className="mock-top"><span className="muted">{queue.length} left today · {c.section}</span><span className="muted">{box ? `Box ${box} of 5` : "New card"}</span></div>
      <button className={"flash" + (flip ? " back" : "")} onClick={() => setFlip(!flip)} aria-label={flip ? "Show question" : "Show answer"}>
        {!flip ? (
          <><span className={`badge ${(c.q.difficulty ?? "Medium").toLowerCase()}`}>{c.q.difficulty ?? "Medium"}</span><span className="fq">{c.q.q}</span><span className="muted">Click to reveal, then grade yourself honestly</span></>
        ) : (
          <span className="fa"><span className="qlabel">Key points</span>{c.q.key_points?.length ? <ul>{c.q.key_points.map((k, n) => <li key={n}>{k}</li>)}</ul> : <span>{c.q.a}</span>}</span>
        )}
      </button>
      <div className="actions">
        <span className="muted srs-note">Knew it: back in {INTERVAL[Math.min(5, (box ?? 0) + 1) - 1] || 1} day(s). Missed: again today.</span>
        <div style={{ display: "flex", gap: 8 }}>
          <button className="btn" onClick={() => grade(false)} disabled={!flip}>Missed it</button>
          <button className="btn primary" onClick={() => grade(true)} disabled={!flip}><Icon name="check" size={16} />Knew it</button>
        </div>
      </div>
    </>
  );
}

function Flashcards({ plan, si, done, setDone }: { plan: StudyPlan; si: number; done: Props["done"]; setDone: Props["setDone"] }) {
  const cards = plan.sections[si].questions.map((q, qi) => ({ q, id: `${si}-${qi}` }));
  const [i, setI] = useState(0);
  const [flip, setFlip] = useState(false);
  useEffect(() => { setI(0); setFlip(false); }, [si]);
  const c = cards[Math.min(i, cards.length - 1)];
  const go = (d: number) => { setFlip(false); setI((x) => (x + d + cards.length) % cards.length); };
  const mark = (knew: boolean) => { setDone({ ...done, [c.id]: knew }); go(1); };

  useEffect(() => {
    const onKey = (e: KeyboardEvent) => {
      if ((e.target as HTMLElement).closest("input,textarea,select")) return;
      if (e.key === " ") { e.preventDefault(); setFlip((f) => !f); }
      if (e.key === "ArrowRight") go(1);
      if (e.key === "ArrowLeft") go(-1);
    };
    window.addEventListener("keydown", onKey);
    return () => window.removeEventListener("keydown", onKey);
  });
  if (!c) return <p className="muted">No cards in this area.</p>;
  const known = cards.filter((x) => done[x.id]).length;

  return (
    <>
      <div className="mock-top"><span className="muted">Card {i + 1} of {cards.length}</span><span className="muted">{known} known</span></div>
      <div className="bar"><i style={{ width: `${((i + 1) / cards.length) * 100}%` }} /></div>
      <button className={"flash" + (flip ? " back" : "")} onClick={() => setFlip(!flip)} aria-label={flip ? "Show question" : "Show answer"}>
        {!flip ? (
          <>
            <span className={`badge ${(c.q.difficulty ?? "Medium").toLowerCase()}`}>{c.q.difficulty ?? "Medium"}</span>
            <span className="fq">{c.q.q}</span>
            <span className="muted">Click or press Space to reveal</span>
          </>
        ) : (
          <span className="fa">
            <span className="qlabel">Key points</span>
            {c.q.key_points?.length ? <ul>{c.q.key_points.map((k, n) => <li key={n}>{k}</li>)}</ul> : <span>{c.q.a}</span>}
          </span>
        )}
      </button>
      <div className="actions">
        <button className="btn" onClick={() => go(-1)}><Icon name="arrowLeft" size={16} />Previous</button>
        <div style={{ display: "flex", gap: 8 }}>
          <button className="btn" onClick={() => mark(false)}>Still learning</button>
          <button className="btn primary" onClick={() => mark(true)}><Icon name="check" size={16} />I knew it</button>
        </div>
      </div>
    </>
  );
}

function QuizRunner({ plan, si, role }: { plan: StudyPlan; si: number; role: string }) {
  const [items, setItems] = useState<QuizItem[] | null>(null);
  const [i, setI] = useState(0);
  const [picked, setPicked] = useState<number | null>(null);
  const [right, setRight] = useState(0);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState("");
  useEffect(() => { setItems(null); setError(""); }, [si]);

  const start = async () => {
    const s = plan.sections[si];
    const material = s.questions.slice(0, 25).map((q) => `${q.q} | ${(q.key_points ?? []).join("; ") || q.a.slice(0, 300)}`);
    setBusy(true); setError("");
    try { setItems(await makeQuiz(role, s.title, material, 8)); setI(0); setPicked(null); setRight(0); }
    catch (e) { setError((e as Error).message); }
    finally { setBusy(false); }
  };

  if (!items) {
    return (
      <div className="center-box">
        <p className="muted">8 multiple-choice questions generated from "{plan.sections[si].title}".</p>
        <button className="btn primary" onClick={start} disabled={busy}>
          {busy ? <><div className="spin" style={{ width: 16, height: 16, borderTopColor: "#fff" }} />Generating quiz…</> : <><Icon name="play" size={16} />Start quiz</>}
        </button>
        {error && <div className="alert" role="alert"><Icon name="alert" size={16} />{error}</div>}
      </div>
    );
  }
  if (i >= items.length) {
    const pct = Math.round((right / items.length) * 100);
    return (
      <div className="center-box">
        <div className={`score ${pct >= 70 ? "good" : pct >= 40 ? "mid" : "low"}`} style={{ justifyContent: "center" }}>
          <div className="val">{right}<small>/{items.length}</small></div>
          <p>{pct >= 70 ? "Great work. You know this area well." : pct >= 40 ? "Getting there. Review the questions you missed." : "Worth another pass through this area's questions."}</p>
        </div>
        <button className="btn primary" onClick={start} disabled={busy}><Icon name="refresh" size={16} />New quiz</button>
      </div>
    );
  }
  const it = items[i];
  const choose = (k: number) => { if (picked !== null) return; setPicked(k); if (k === it.answer_index) setRight((r) => r + 1); };

  return (
    <>
      <div className="mock-top"><span className="muted">Question {i + 1} of {items.length}</span><span className="muted">{right} correct</span></div>
      <div className="bar"><i style={{ width: `${(i / items.length) * 100}%` }} /></div>
      <p className="pq">{it.question}</p>
      <div className="opts">
        {it.options.map((o, k) => {
          const state = picked === null ? "" : k === it.answer_index ? "right" : k === picked ? "wrong" : "dim";
          return (
            <button key={k} className={"opt " + state} onClick={() => choose(k)} disabled={picked !== null}>
              <span className="ol">{"ABCD"[k]}</span>{o}
            </button>
          );
        })}
      </div>
      {picked !== null && (
        <>
          <div className={picked === it.answer_index ? "info" : "avoid"}><Icon name={picked === it.answer_index ? "check" : "alert"} size={16} /><span>{it.explanation}</span></div>
          <div className="actions"><span /><button className="btn primary" onClick={() => { setI(i + 1); setPicked(null); }}>{i + 1 < items.length ? "Next" : "See score"}<Icon name="arrowRight" size={16} /></button></div>
        </>
      )}
    </>
  );
}

export default function Revise({ plan, role, done, setDone, setPlan }: Props) {
  const [mode, setMode] = useState<"due" | "cards" | "quiz">("due");
  const dueCount = dueCards(plan).length;
  const [si, setSi] = useState(0);
  return (
    <>
      <div className="toolbar">
        <div className="seg" role="tablist">
          <button role="tab" aria-selected={mode === "due"} onClick={() => setMode("due")}><Icon name="calendar" size={15} />Due today<span className="n-pill">{Math.min(dueCount, 20)}</span></button>
          <button role="tab" aria-selected={mode === "cards"} onClick={() => setMode("cards")}><Icon name="cards" size={15} />Browse cards</button>
          <button role="tab" aria-selected={mode === "quiz"} onClick={() => setMode("quiz")}><Icon name="list" size={15} />Quiz</button>
        </div>
        {mode !== "due" && <select value={si} onChange={(e) => setSi(+e.target.value)} aria-label="Question area" style={{ maxWidth: 280 }}>
          {plan.sections.map((s, k) => <option key={k} value={k}>{s.title} ({s.questions.length})</option>)}
        </select>}
      </div>
      <div className="card">
        {mode === "due" ? <DueReview plan={plan} setPlan={setPlan} done={done} setDone={setDone} /> : mode === "cards" ? <Flashcards plan={plan} si={si} done={done} setDone={setDone} /> : <QuizRunner plan={plan} si={si} role={role} />}
      </div>
    </>
  );
}
