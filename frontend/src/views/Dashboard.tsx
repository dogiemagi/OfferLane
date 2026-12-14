import { useEffect, useState } from "react";
import { deletePlan, getStats, listPlans } from "../api";
import Icon from "../Icon";
import type { PlanSummary, Stats, User } from "../types";
import { planDay } from "../days";

const ago = (iso: string) => {
  const s = (Date.now() - new Date(iso).getTime()) / 1000;
  if (s < 60) return "just now";
  if (s < 3600) return `${Math.floor(s / 60)} min ago`;
  if (s < 86400) return `${Math.floor(s / 3600)} h ago`;
  const d = Math.floor(s / 86400);
  return d === 1 ? "yesterday" : `${d} days ago`;
};
const localDay = (d: Date) => `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, "0")}-${String(d.getDate()).padStart(2, "0")}`;
const greeting = () => { const h = new Date().getHours(); return h < 12 ? "Good morning" : h < 17 ? "Good afternoon" : "Good evening"; };

function StatCard({ icon, label, value, sub }: { icon: string; label: string; value: string; sub?: string }) {
  return (
    <div className="card stat">
      <div className="stat-ico"><Icon name={icon} size={18} /></div>
      <div><div className="stat-val">{value}</div><div className="stat-lbl">{label}</div>{sub && <div className="stat-sub">{sub}</div>}</div>
    </div>
  );
}

export default function Dashboard({ user, onNew, onOpen }: { user: User; onNew: () => void; onOpen: (id: number) => void }) {
  const [plans, setPlans] = useState<PlanSummary[] | null>(null);
  const [stats, setStats] = useState<Stats | null>(null);
  const [error, setError] = useState("");

  const load = () => {
    setError("");
    Promise.all([listPlans(), getStats()]).then(([p, s]) => { setPlans(p); setStats(s); }).catch((e) => setError(e.message));
  };
  useEffect(load, []);

  const remove = async (p: PlanSummary) => {
    if (!window.confirm(`Delete the plan for ${p.role}${p.company ? ` at ${p.company}` : ""}? This can't be undone.`)) return;
    try { await deletePlan(p.id); load(); } catch (e) { setError((e as Error).message); }
  };

  const first = user.name.split(" ")[0];
  if (error) return <div className="alert" role="alert"><Icon name="alert" size={16} />{error} <button className="btn sm" onClick={load}>Retry</button></div>;
  if (!plans || !stats) return <div className="loading"><div className="spin" /><div><b>Loading your dashboard</b></div></div>;

  const pct = stats.questions ? Math.round((stats.ready / stats.questions) * 100) : 0;
  const active = new Set(stats.active_days);
  const days = Array.from({ length: 28 }, (_, k) => { const d = new Date(); d.setDate(d.getDate() - 27 + k); return localDay(d); });
  const last = stats.mocks.at(-1);

  return (
    <>
      <div className="content-head">
        <div><h1>{greeting()}, {first}</h1><p>{plans.length ? "Pick up where you left off, or start a plan for another role." : "Let's build your first interview plan."}</p></div>
        <button className="btn primary" onClick={onNew}><Icon name="plus" size={16} />New plan</button>
      </div>

      {plans.length === 0 ? (
        <div className="card empty">
          <div className="drop-ico"><Icon name="sparkle" size={24} /></div>
          <h2>Create your first plan</h2>
          <p className="muted">Upload your resume, pick a role and company, and get a day-by-day plan with tailored questions.</p>
          <button className="btn primary" onClick={onNew}><Icon name="upload" size={16} />Upload resume</button>
        </div>
      ) : (
        <>
          <div className="stats">
            <StatCard icon="check" label="Questions ready" value={`${stats.ready}/${stats.questions}`} sub={`${pct}% of all plans`} />
            <StatCard icon="play" label="Mock interviews" value={String(stats.mocks.length)} sub={stats.best_mock !== null ? `Best score ${stats.best_mock}/100` : "None yet"} />
            <StatCard icon="sparkle" label="Day streak" value={String(stats.streak)} sub={stats.streak ? "Keep it going" : "Practise today to start"} />
            <StatCard icon="list" label="Plans" value={String(stats.plans)} />
          </div>

          <div className="dash-grid">
            <div className="card">
              <div className="card-title">Your plans</div>
              <div className="plan-list">
                {plans.map((p) => {
                  const pp = p.total ? Math.round((p.ready / p.total) * 100) : 0;
                  return (
                    <div className="plan-row" key={p.id}>
                      <button className="plan-main" onClick={() => onOpen(p.id)}>
                        <span className="plan-ico"><Icon name={p.company ? "building" : "target"} size={18} /></span>
                        <span className="plan-txt">
                          <b>{p.role}{p.company ? ` · ${p.company}` : ""}</b>
                          <span className="muted">{(() => { const d = planDay(p.created_at, p.timeline); return d.over ? "Plan complete" : `Day ${d.day} of ${d.total}`; })()} · updated {ago(p.updated_at)}</span>
                          <span className="bar thin"><i style={{ width: `${pp}%` }} /></span>
                        </span>
                        <span className="plan-pct">{pp}%</span>
                      </button>
                      <button className="btn ghost sm icon-only" onClick={() => remove(p)} aria-label={`Delete plan for ${p.role}`} title="Delete plan"><Icon name="x" size={16} /></button>
                    </div>
                  );
                })}
              </div>
            </div>

            <div className="side-stack">
              <div className="card">
                <div className="card-title">Activity</div>
                <p className="card-sub">Last 4 weeks</p>
                <div className="heat">
                  {days.map((d) => <span key={d} className={active.has(d) ? "on" : ""} title={d} />)}
                </div>
              </div>
              <div className="card">
                <div className="card-title">Mock interview scores</div>
                {stats.mocks.length === 0 ? (
                  <p className="muted">Take a mock interview from any plan to track your scores here.</p>
                ) : (
                  <>
                    <p className="card-sub">Latest: {last!.overall}/100 · {ago(last!.created_at)}</p>
                    <div className="trend" role="img" aria-label={`Mock scores: ${stats.mocks.map((m) => m.overall).join(", ")}`}>
                      {stats.mocks.map((m) => (
                        <span key={m.id} className={m.overall >= 70 ? "good" : m.overall >= 45 ? "mid" : "low"} style={{ height: `${Math.max(6, m.overall)}%` }} title={`${m.overall}/100`} />
                      ))}
                    </div>
                  </>
                )}
              </div>
            </div>
          </div>
        </>
      )}
    </>
  );
}
