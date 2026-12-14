import { useEffect, useRef, useState } from "react";
import { getMockReport } from "../api";
import Icon from "../Icon";
import { MicButton, SpeakButton, speak, stopSpeaking } from "../speech";
import { DeliveryCard, analyse } from "../delivery";
import type { MockAnswer, MockReport, StudyPlan } from "../types";

interface Props { plan: StudyPlan; role: string; company: string; onFinish?: (answers: MockAnswer[], report: MockReport) => void }
type Phase = "setup" | "run" | "scoring" | "report";

const shuffle = <T,>(a: T[]) => a.map((x) => [Math.random(), x] as const).sort((p, q) => p[0] - q[0]).map((p) => p[1]);
const fmt = (s: number) => `${Math.floor(s / 60)}:${String(s % 60).padStart(2, "0")}`;

/** Pick questions across sections, easier first, like a real interview flow. */
function pickQuestions(plan: StudyPlan, n: number): string[] {
  const order = { Easy: 0, Medium: 1, Hard: 2 } as const;
  const pools = plan.sections.map((s) => shuffle(s.questions));
  const picked: { q: string; d: number }[] = [];
  for (let round = 0; picked.length < n && round < 50; round++) {
    for (const pool of pools) {
      const q = pool[round];
      if (q && picked.length < n) picked.push({ q: q.q, d: order[q.difficulty ?? "Medium"] ?? 1 });
    }
  }
  return picked.sort((a, b) => a.d - b.d).map((x) => x.q);
}

export default function MockInterview({ plan, role, company, onFinish }: Props) {
  const [phase, setPhase] = useState<Phase>("setup");
  const [count, setCount] = useState(5);
  const [readAloud, setReadAloud] = useState(true);
  const [qs, setQs] = useState<string[]>([]);
  const [i, setI] = useState(0);
  const [answers, setAnswers] = useState<MockAnswer[]>([]);
  const [text, setText] = useState("");
  const [secs, setSecs] = useState(0);
  const [report, setReport] = useState<MockReport | null>(null);
  const [error, setError] = useState("");
  const timer = useRef<number | undefined>(undefined);

  useEffect(() => {
    if (phase !== "run") return;
    timer.current = window.setInterval(() => setSecs((s) => s + 1), 1000);
    return () => window.clearInterval(timer.current);
  }, [phase, i]);
  useEffect(() => { if (phase === "run" && readAloud && qs[i]) speak(qs[i]); }, [phase, i, qs, readAloud]);
  useEffect(() => () => stopSpeaking(), []);

  const start = () => {
    setQs(pickQuestions(plan, count)); setI(0); setAnswers([]); setText(""); setSecs(0);
    setReport(null); setError(""); setPhase("run");
  };
  const score = async (all: MockAnswer[]) => {
    setPhase("scoring");
    try { const r = await getMockReport(role, company, all); setReport(r); setPhase("report"); onFinish?.(all, r); }
    catch (e) { setError((e as Error).message); setPhase("report"); }
  };
  const next = () => {
    stopSpeaking();
    const all = [...answers, { question: qs[i], answer: text.trim(), seconds: secs }];
    setAnswers(all); setText(""); setSecs(0);
    if (i + 1 < qs.length) setI(i + 1); else score(all);
  };

  if (phase === "setup") {
    return (
      <div className="card">
        <div className="card-title"><Icon name="play" />Start a mock interview</div>
        <p className="card-sub">Questions come one at a time, mixed from every area, easy to hard. Answer by typing or speaking. You get a full report at the end.</p>
        <label>Number of questions</label>
        <div className="pick">{[3, 5, 8].map((n) => <button key={n} type="button" aria-pressed={count === n} onClick={() => setCount(n)}>{n} questions · ~{n * 2} min</button>)}</div>
        <label className="check" style={{ marginTop: 16 }}><input type="checkbox" checked={readAloud} onChange={(e) => setReadAloud(e.target.checked)} />Read questions aloud</label>
        <div className="actions"><span /><button className="btn primary" onClick={start}><Icon name="play" size={16} />Start interview</button></div>
      </div>
    );
  }

  if (phase === "run") {
    return (
      <div className="card">
        <div className="mock-top">
          <span className="muted">Question {i + 1} of {qs.length}</span>
          <span className={"timer" + (secs > 150 ? " over" : "")}><Icon name="clock" size={15} />{fmt(secs)}</span>
        </div>
        <div className="bar"><i style={{ width: `${(i / qs.length) * 100}%` }} /></div>
        <p className="pq">{qs[i]}</p>
        <textarea value={text} onChange={(e) => setText(e.target.value)} rows={7} placeholder="Type or speak your answer…" autoFocus />
        <div className="tools">
          <MicButton value={text} onChange={setText} />
          <SpeakButton text={qs[i]} />
          <span className="muted">Aim for 1–2 minutes.</span>
        </div>
        <div className="actions">
          <button className="btn ghost" onClick={() => { stopSpeaking(); setPhase("setup"); }}>End interview</button>
          <button className="btn primary" onClick={next}>
            {i + 1 < qs.length ? <>Next question<Icon name="arrowRight" size={16} /></> : <>Finish and get report<Icon name="check" size={16} /></>}
          </button>
        </div>
      </div>
    );
  }

  if (phase === "scoring") {
    return <div className="loading"><div className="spin" /><div><b>Scoring your interview</b><span>Usually under 30 seconds</span></div></div>;
  }

  // report
  const lvl = report ? (report.overall >= 70 ? "good" : report.overall >= 45 ? "mid" : "low") : "";
  return (
    <>
      {error && (
        <div className="card">
          <div className="alert" role="alert"><Icon name="alert" size={16} />{error}</div>
          <div className="actions"><span /><button className="btn primary" onClick={() => score(answers)}>Try scoring again</button></div>
        </div>
      )}
      {report && (
        <>
          <div className="card">
            <div className={`score ${lvl}`}><div className="val">{report.overall}<small>/100</small></div><p>{report.verdict}</p></div>
            <div className="fbgrid">
              <div><div className="qlabel" style={{ color: "var(--ok)" }}>Strengths</div><ul>{report.strengths.map((s, k) => <li key={k}>{s}</li>)}</ul></div>
              <div><div className="qlabel" style={{ color: "var(--warn)" }}>Weak areas</div><ul>{report.weak_areas.map((s, k) => <li key={k}>{s}</li>)}</ul></div>
            </div>
            <div className="qlabel" style={{ marginTop: 16 }}>Next steps</div>
            <ul>{report.next_steps.map((s, k) => <li key={k}>{s}</li>)}</ul>
          </div>
          <div className="card">
            <div className="card-title">Question by question</div>
            <ol className="mock-items">
              {answers.map((a, k) => (
                <li key={k}>
                  <div className="mi-head"><b>{a.question}</b><span className={"pill " + ((report.items[k]?.score ?? 0) >= 7 ? "good" : (report.items[k]?.score ?? 0) >= 4 ? "mid" : "low")}>{report.items[k]?.score ?? 0}/10</span></div>
                  <p className="muted">{fmt(a.seconds)} · {a.answer ? `${a.answer.split(/\s+/).length} words` : "No answer"}</p>
                  <p>{report.items[k]?.comment}</p>
                  {a.answer && <DeliveryCard d={analyse(a.answer, a.question)} />}
                </li>
              ))}
            </ol>
          </div>
        </>
      )}
      <div className="actions"><span /><button className="btn primary" onClick={() => setPhase("setup")}><Icon name="refresh" size={16} />New mock interview</button></div>
    </>
  );
}
