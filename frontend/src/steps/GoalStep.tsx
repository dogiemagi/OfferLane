import { useEffect, useState } from "react";
import { createPlan } from "../api";
import Icon from "../Icon";
import { DEFAULT_FOCUS, FOCUS, ROLES, TIMELINES, type Goal, type Profile, type StudyPlan } from "../types";

interface Props { profile: Profile; goal: Goal; onBack: () => void; onPlan: (g: Goal, p: StudyPlan) => void | Promise<void> }

function useElapsed(active: boolean) {
  const [s, setS] = useState(0);
  useEffect(() => {
    if (!active) return;
    setS(0);
    const t = setInterval(() => setS((x) => x + 1), 1000);
    return () => clearInterval(t);
  }, [active]);
  return `${Math.floor(s / 60)}:${String(s % 60).padStart(2, "0")}`;
}

export default function GoalStep({ profile, goal, onBack, onPlan }: Props) {
  const known = ROLES.includes(goal.role);
  const [role, setRole] = useState(known ? goal.role : goal.role ? "Other" : ROLES[0]);
  const [other, setOther] = useState(known ? "" : goal.role);
  const [timeline, setTimeline] = useState(goal.timeline);
  const valid = goal.focus.filter((f) => FOCUS.includes(f));
  const [focus, setFocus] = useState(valid.length ? valid : DEFAULT_FOCUS);
  const [company, setCompany] = useState(goal.company);
  const [details, setDetails] = useState(goal.company_details);
  const [jd, setJd] = useState(goal.job_description ?? "");
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState("");
  const elapsed = useElapsed(busy);

  const toggle = (f: string) => setFocus(focus.includes(f) ? focus.filter((x) => x !== f) : [...focus, f]);

  async function build() {
    const finalRole = role === "Other" ? other.trim() : role;
    if (finalRole.length < 2) return setError("Choose or type a target role.");
    if (!focus.length) return setError("Pick at least one focus area.");
    const g: Goal = { role: finalRole, timeline, focus, company: company.trim(), company_details: details.trim(), job_description: jd.trim() };
    setError(""); setBusy(true);
    try { await onPlan(g, await createPlan(profile, g)); }
    catch (e) { setError((e as Error).message); }
    finally { setBusy(false); }
  }

  return (
    <section>
      <div className="head">
        <h1>Set your goal</h1>
        <p>Tell us the role and company you're preparing for. Everything except the role is optional.</p>
      </div>

      <fieldset className="card" disabled={busy}>
        <div className="card-title"><Icon name="target" />Role and timeline</div>
        <div className="card-sub">We'll tailor depth and the day plan to these.</div>
        <div className="g2">
          <div>
            <label htmlFor="role">Target role</label>
            <select id="role" value={role} onChange={(e) => setRole(e.target.value)}>
              {[...ROLES, "Other"].map((r) => <option key={r}>{r}</option>)}
            </select>
            {role === "Other" && <input style={{ marginTop: 8 }} value={other} placeholder="Type your role" aria-label="Your role" onChange={(e) => setOther(e.target.value)} />}
          </div>
          <div>
            <label>Interview in</label>
            <div className="pick">
              {TIMELINES.map((t) => <button key={t} type="button" aria-pressed={timeline === t} onClick={() => setTimeline(t)}>{t}</button>)}
            </div>
          </div>
        </div>
      </fieldset>

      <fieldset className="card" disabled={busy}>
        <div className="card-title"><Icon name="building" />Company <span className="optional">(optional)</span></div>
        <div className="card-sub">Adds questions candidates reported for this company, with links to each source.</div>
        <div className="g2">
          <div>
            <label htmlFor="company">Company name</label>
            <input id="company" value={company} maxLength={100} placeholder="e.g. Infosys, Zoho, Google" onChange={(e) => setCompany(e.target.value)} />
          </div>
          <div>
            <label htmlFor="details">Website or job post <span className="optional">(optional)</span></label>
            <input id="details" value={details} maxLength={2000} placeholder="Paste a link or key details" onChange={(e) => setDetails(e.target.value)} />
          </div>
        </div>
      </fieldset>

      <fieldset className="card" disabled={busy}>
        <div className="card-title"><Icon name="doc" />Job description <span className="optional">(optional, recommended)</span></div>
        <div className="card-sub">Paste the job post. Questions will target its responsibilities and required skills.</div>
        <textarea value={jd} onChange={(e) => setJd(e.target.value)} rows={5} maxLength={8000} placeholder="Paste the job description here…" aria-label="Job description" />
        {jd.trim() && <p className="hint">{jd.trim().split(/\s+/).length} words · we use up to the first ~600 words.</p>}
      </fieldset>

      <fieldset className="card" disabled={busy}>
        <div className="card-title"><Icon name="list" />Question areas</div>
        <div className="card-sub">Each area gets 15 detailed questions, and you can load more later.</div>
        <div className="pick">
          {FOCUS.map((f) => (
            <button key={f} type="button" aria-pressed={focus.includes(f)} onClick={() => toggle(f)}>
              {focus.includes(f) && <Icon name="check" size={14} />}{f}
            </button>
          ))}
        </div>
      </fieldset>

      {busy && (
        <div className="loading">
          <div className="spin" />
          <div>
            <b>{company.trim() ? `Researching ${company.trim()} and writing your plan` : "Writing your plan"} · {elapsed}</b>
            <span>Usually 1–3 minutes. Keep this tab open.</span>
          </div>
        </div>
      )}
      {error && <div className="alert" role="alert"><Icon name="alert" size={16} />{error}</div>}

      <div className="actions">
        <button className="btn" onClick={onBack} disabled={busy}><Icon name="arrowLeft" size={16} />Back</button>
        <button className="btn primary" onClick={build} disabled={busy}><Icon name="sparkle" size={16} />Generate my plan</button>
      </div>
    </section>
  );
}
