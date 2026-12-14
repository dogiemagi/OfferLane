import { useState } from "react";
import { moreQuestions } from "../api";
import Icon from "../Icon";
import { safeUrl, type Goal, type MockAnswer, type MockReport, type Profile, type Question, type ResumeReview, type StudyPlan } from "../types";
import Practice from "./Practice";
import MockInterview from "./MockInterview";
import Revise from "./Revise";
import ResumeReviewView from "./ResumeReviewView";
import Resources from "./Resources";
import Coach from "./Coach";
import { dayRange, planDay } from "../days";
import { SharePanel } from "../views/Share";
import { exportPlan, type Format } from "../exporters";

const host = (u: string) => { try { return new URL(u).hostname.replace(/^www\./, ""); } catch { return u; } };

interface Props {
  plan: StudyPlan;
  setPlan: (p: StudyPlan) => void;
  profile: Profile;
  goal: Goal;
  done: Record<string, boolean>;
  setDone: (d: Record<string, boolean>) => void;
  review: ResumeReview | null;
  setReview: (r: ResumeReview) => void;
  onMockDone: (answers: MockAnswer[], report: MockReport) => void;
  onEdit: () => void;
  planId: number;
  onPlanChanged: () => void;
  createdAt: string;
}
type Tab = "coach" | "plan" | "qs" | "practice" | "mock" | "revise" | "resume" | "resources" | "company" | "intro";

export function CodeBlock({ code, lang }: { code: string; lang?: string }) {
  const [copied, setCopied] = useState(false);
  const copy = async () => { try { await navigator.clipboard.writeText(code); setCopied(true); setTimeout(() => setCopied(false), 1500); } catch { /* ignore */ } };
  return (
    <div className="code">
      <div className="code-head"><span>{lang || "code"}</span><button className="btn sm ghost" onClick={copy}><Icon name="copy" size={13} />{copied ? "Copied" : "Copy"}</button></div>
      <pre><code>{code}</code></pre>
    </div>
  );
}

function QuestionCard({ q, ready, onReady, onPractice }: {
  q: Question; ready: boolean; onReady: (v: boolean) => void; onPractice: () => void;
}) {
  const diff = q.difficulty ?? "Medium";
  return (
    <details className="q">
      <summary>
        <span className={`badge ${diff.toLowerCase()}`}>{diff}</span>
        <span className="qt">{q.q}</span>
        {ready && <span className="ready"><Icon name="check" size={14} />Ready</span>}
      </summary>
      <div className="qbody">
        {q.key_points?.length > 0 && (
          <>
            <div className="qlabel">What the interviewer listens for</div>
            <div className="kp"><ul>{q.key_points.map((k, i) => <li key={i}>{k}</li>)}</ul></div>
          </>
        )}
        <div className="qlabel">Model answer</div>
        <p className="model">{q.a}</p>
        {q.code && <CodeBlock code={q.code} lang={q.code_lang} />}
        {q.follow_ups?.length > 0 && (
          <><div className="qlabel">Likely follow-ups</div><ul>{q.follow_ups.map((f, i) => <li key={i}>{f}</li>)}</ul></>
        )}
        {q.mistakes && <div className="avoid"><Icon name="alert" size={16} /><span><b>Avoid:</b> {q.mistakes}</span></div>}
        {q.tip && <p className="tip">Tip: {q.tip}</p>}
        {safeUrl(q.source_url) && (
          <a className="src" href={safeUrl(q.source_url)} target="_blank" rel="noopener noreferrer"><Icon name="link" size={14} />Source: {host(q.source_url)}</a>
        )}
        <div className="qfoot">
          <label className="check">
            <input type="checkbox" checked={ready} onChange={(e) => onReady(e.target.checked)} />
            I can answer this
          </label>
          <button className="btn sm" onClick={onPractice}><Icon name="mic" size={14} />Practise</button>
        </div>
      </div>
    </details>
  );
}

export default function PlanStep({ plan, setPlan, profile, goal, done, setDone, review, setReview, onMockDone, onEdit, planId, onPlanChanged, createdAt }: Props) {
  const pd = planDay(createdAt, goal.timeline);
  const todayIdx = plan.plan.findIndex((d) => { const r = dayRange(d.day); return !!r && pd.day >= r[0] && pd.day <= r[1]; });
  const today = todayIdx >= 0 ? plan.plan[todayIdx] : null;
  const [tab, setTab] = useState<Tab>("plan");
  const [copied, setCopied] = useState("");
  const [search, setSearch] = useState("");
  const [loading, setLoading] = useState<number | null>(null);
  const [moreErr, setMoreErr] = useState<{ i: number; msg: string } | null>(null);
  const [practiceQ, setPracticeQ] = useState<Question | null>(null);

  const all = plan.sections.flatMap((s) => s.questions);
  const total = all.length;
  const ready = Object.values(done).filter(Boolean).length;
  const pct = Math.round((ready / (total || 1)) * 100);
  const term = search.trim().toLowerCase();

  const loadMore = async (si: number) => {
    setLoading(si); setMoreErr(null);
    try {
      const s = plan.sections[si];
      const extra = await moreQuestions(profile, goal, s.title, s.questions.map((q) => q.q));
      setPlan({ ...plan, sections: plan.sections.map((x, i) => (i === si ? { ...x, questions: [...x.questions, ...extra] } : x)) });
    } catch (e) {
      setMoreErr({ i: si, msg: (e as Error).message });
    } finally {
      setLoading(null);
    }
  };
  const [dlOpen, setDlOpen] = useState(false);
  const [shareOpen, setShareOpen] = useState(false);
  const download = (f: Format) => { setDlOpen(false); exportPlan(f, plan, goal); };
  const copy = async () => {
    try { await navigator.clipboard.writeText(plan.intro); setCopied("Copied"); }
    catch { setCopied("Copy failed"); }
  };
  const go = (k: Tab) => { setTab(k); if (k === "practice") setPracticeQ(null); window.scrollTo(0, 0); };

  type T = { k: Tab; label: string; icon: string; n?: number };
  const groups: { title: string; items: T[] }[] = [
    { title: "Coach", items: [{ k: "coach", label: "Ask your coach", icon: "sparkle" }] },
    { title: "Prepare", items: [
      { k: "plan", label: "Study plan", icon: "calendar" },
      { k: "qs", label: "Questions", icon: "list", n: total },
      { k: "intro", label: "Introduce yourself", icon: "user" },
      ...(plan.company ? [{ k: "company" as Tab, label: goal.company || "Company", icon: "building" }] : []),
      { k: "resources", label: "Resources & experiences", icon: "link" },
    ] },
    { title: "Practise", items: [
      { k: "mock", label: "Mock interview", icon: "play" },
      { k: "practice", label: "Answer practice", icon: "mic" },
      { k: "revise", label: "Flashcards & quiz", icon: "cards" },
    ] },
    { title: "Improve", items: [{ k: "resume", label: "Resume review", icon: "doc" }] },
  ];

  return (
    <div className="dash">
      <aside className="side">
        <div className="card sumcard">
          <div className="progress">
            <div className="ring" style={{ ["--p" as string]: pct }}><span>{pct}%</span></div>
            <div><b>{ready} of {total} ready</b><small>Tick questions as you master them</small></div>
          </div>
          <div className="meta">
            <div><Icon name="target" size={15} />{goal.role}</div>
            {goal.company && <div><Icon name="building" size={15} />{goal.company}</div>}
            <div><Icon name="calendar" size={15} />{pd.over ? `Plan complete · ${goal.timeline}` : `Day ${pd.day} of ${pd.total}`}</div>
          </div>
        </div>
        <nav className="card nav" role="tablist" aria-label="Plan sections">
          {groups.map((g) => (
            <div className="nav-group" key={g.title}>
              <div className="nav-title">{g.title}</div>
              {g.items.map((t) => (
                <button key={t.k} role="tab" aria-selected={tab === t.k} onClick={() => go(t.k)}>
                  <Icon name={t.icon} size={17} />{t.label}{t.n !== undefined && <span className="n">{t.n}</span>}
                </button>
              ))}
            </div>
          ))}
        </nav>
        <div className="card nav">
          <button onClick={() => setDlOpen(!dlOpen)} aria-expanded={dlOpen}><Icon name="download" size={17} />Download study plan</button>
          {dlOpen && (
            <div className="dl-menu">
              {([["pdf", "PDF", "Print-ready, best for reading"], ["word", "Word (.doc)", "Edit in Word or Google Docs"], ["markdown", "Markdown (.md)", "Notion, Obsidian, GitHub"], ["text", "Plain text (.txt)", "Works anywhere"]] as [Format, string, string][]).map(([f, n, d]) => (
                <button key={f} onClick={() => download(f)}><b>{n}</b><span>{d}</span></button>
              ))}
            </div>
          )}
          <button onClick={onEdit}><Icon name="refresh" size={17} />New plan from these details</button>
          <button onClick={() => setShareOpen(!shareOpen)} aria-expanded={shareOpen}><Icon name="link" size={17} />Share progress</button>
          {shareOpen && <SharePanel planId={planId} />}
        </div>
      </aside>

      <div>
        {tab === "plan" && (
          <section>
            <div className="content-head"><div><h2>Your study plan</h2><p>A day-by-day schedule until your interview.</p></div></div>
            {today && (
              <div className="today card">
                <div className="today-head"><span className="pill-day">Today · Day {pd.day} of {pd.total}</span><b>{today.focus}</b></div>
                <ul>{today.tasks.map((t, j) => <li key={j}>{t}</li>)}</ul>
                <div className="today-cta">
                  <button className="btn sm primary" onClick={() => go("qs")}><Icon name="list" size={14} />Practise questions</button>
                  <button className="btn sm" onClick={() => go("mock")}><Icon name="play" size={14} />Take a mock interview</button>
                </div>
              </div>
            )}
            {pd.over && <div className="info"><Icon name="check" size={16} /><span>Your {goal.timeline} plan is complete. Keep practising with mock interviews and the coach, or start a new plan.</span></div>}
            <div className="headline"><Icon name="sparkle" />{plan.headline}</div>
            <div className="card">
              <div className="timeline">
                {plan.plan.map((d, i) => (
                  <div className={"tl" + (i === todayIdx ? " now" : (dayRange(d.day)?.[1] ?? 0) < pd.day ? " past" : "")} key={i}>
                    <div className="day">{d.day}</div>
                    <h4>{d.focus}</h4>
                    <ul>{d.tasks.map((t, j) => <li key={j}>{t}</li>)}</ul>
                  </div>
                ))}
              </div>
            </div>
          </section>
        )}

        {tab === "qs" && (
          <section>
            <div className="content-head"><div><h2>Interview questions</h2><p>{total} questions across {plan.sections.length} areas, ordered easy to hard.</p></div></div>
            <div className="toolbar">
              <div className="searchbox">
                <Icon name="search" size={16} />
                <input type="search" value={search} onChange={(e) => setSearch(e.target.value)} placeholder="Search questions and answers" aria-label="Search questions" />
              </div>
            </div>
            {plan.sections.map((s, si) => {
              const list = s.questions.map((q, qi) => ({ q, id: `${si}-${qi}` }))
                .filter(({ q }) => !term || (q.q + " " + q.a).toLowerCase().includes(term));
              if (term && !list.length) return null;
              return (
                <div className="sec" key={si}>
                  <div className="sec-head"><h3>{s.title}</h3><span className="n">{s.questions.length}</span></div>
                  <p className="sec-why">{s.why}</p>
                  {list.map(({ q, id }) => (
                    <QuestionCard key={id} q={q} ready={!!done[id]}
                      onReady={(v) => setDone({ ...done, [id]: v })}
                      onPractice={() => { setPracticeQ(q); setTab("practice"); window.scrollTo(0, 0); }} />
                  ))}
                  {!term && (
                    <button className="btn more" onClick={() => loadMore(si)} disabled={loading !== null}>
                      {loading === si ? <><div className="spin" style={{ width: 16, height: 16 }} />Generating 10 more…</> : <><Icon name="plus" size={16} />Load 10 more questions</>}
                    </button>
                  )}
                  {moreErr?.i === si && <div className="alert" role="alert"><Icon name="alert" size={16} />{moreErr.msg}</div>}
                </div>
              );
            })}
            {term && !plan.sections.some((s) => s.questions.some((q) => (q.q + " " + q.a).toLowerCase().includes(term))) && (
              <p className="muted">No questions match "{search}".</p>
            )}
          </section>
        )}

        {tab === "practice" && (
          <section>
            <div className="content-head"><div><h2>Practice</h2><p>Answer as you would out loud. You'll get a score and a stronger version of your answer.</p></div></div>
            <Practice key={practiceQ?.q ?? "random"} role={goal.role} questions={all} start={practiceQ} />
          </section>
        )}

        {tab === "company" && plan.company && (
          <section>
            <div className="content-head"><div><h2>{goal.company} interview process</h2><p>Based on web research. Check sources before relying on details.</p></div></div>
            <div className="card"><p>{plan.company.summary}</p></div>
            {plan.company.rounds.length > 0 && (
              <div className="card"><div className="card-title">Interview rounds</div><ol className="rounds">{plan.company.rounds.map((r, i) => <li key={i}>{r}</li>)}</ol></div>
            )}
            <div className="card">
              <div className="card-title"><Icon name="link" />Sources</div>
              {plan.company.sources.length === 0 && <p className="muted">No sources available. Treat company details as general guidance.</p>}
              <ul className="srcs">
                {plan.company.sources.filter((s) => safeUrl(s.url)).map((s) => (
                  <li key={s.url}><a href={s.url} target="_blank" rel="noopener noreferrer">{s.title}</a><span className="host">{host(s.url)}</span></li>
                ))}
              </ul>
            </div>
          </section>
        )}

        {tab === "coach" && (
          <section>
            <div className="content-head"><div><h2>Your AI coach</h2><p>An agent that reads your plan, searches the web and adds practice for you. It shows every step it takes.</p></div></div>
            <Coach planId={planId} storageKey={`offerlane:coach:${planId}`} onPlanChanged={onPlanChanged} />
          </section>
        )}

        {tab === "mock" && (
          <section>
            <div className="content-head"><div><h2>Mock interview</h2><p>A realistic run-through with a timer and a scored report.</p></div></div>
            <MockInterview plan={plan} role={goal.role} company={goal.company} onFinish={onMockDone} />
          </section>
        )}

        {tab === "revise" && (
          <section>
            <div className="content-head"><div><h2>Flashcards & quiz</h2><p>Quick revision of key points, and multiple-choice quizzes to test yourself.</p></div></div>
            <Revise plan={plan} role={goal.role} done={done} setDone={setDone} setPlan={setPlan} />
          </section>
        )}

        {tab === "resume" && (
          <section>
            <div className="content-head"><div><h2>Resume review</h2><p>How your resume reads to recruiters and ATS filters for {goal.role}.</p></div></div>
            <ResumeReviewView profile={profile} goal={goal} review={review} setReview={setReview} />
          </section>
        )}

        {tab === "resources" && (
          <section>
            <div className="content-head"><div><h2>Resources & interview experiences</h2><p>What real candidates were asked, and trusted places to study.</p></div></div>
            <Resources goal={goal} experiences={plan.experiences ?? null} onExperiences={(e) => setPlan({ ...plan, experiences: e })} />
          </section>
        )}

        {tab === "intro" && (
          <section>
            <div className="content-head">
              <div><h2>Tell me about yourself</h2><p>Practise saying this out loud until it sounds like you, not like reading.</p></div>
              <button className="btn" onClick={copy}><Icon name="copy" size={16} />{copied || "Copy script"}</button>
            </div>
            <div className="card"><div className="script">{plan.intro}</div></div>
          </section>
        )}
      </div>
    </div>
  );
}
