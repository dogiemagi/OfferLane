import { useState } from "react";
import { reviewResume } from "../api";
import Icon from "../Icon";
import type { Goal, Profile, ResumeReview } from "../types";

export default function ResumeReviewView({ profile, goal, review, setReview }: {
  profile: Profile; goal: Goal; review: ResumeReview | null; setReview: (r: ResumeReview) => void;
}) {
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState("");
  const [copied, setCopied] = useState(-1);

  const run = async () => {
    setBusy(true); setError("");
    try { setReview(await reviewResume(profile, goal.role, goal.company)); }
    catch (e) { setError((e as Error).message); }
    finally { setBusy(false); }
  };
  const copy = async (t: string, k: number) => {
    try { await navigator.clipboard.writeText(t); setCopied(k); setTimeout(() => setCopied(-1), 1500); } catch { /* ignore */ }
  };

  if (!review) {
    return (
      <div className="card center-box">
        <div className="drop-ico"><Icon name="doc" size={24} /></div>
        <p>Get an ATS-style score for <b>{goal.role}</b>, the keywords recruiters search for that you're missing, and stronger rewrites of your bullet points.</p>
        <button className="btn primary" onClick={run} disabled={busy}>
          {busy ? <><div className="spin" style={{ width: 16, height: 16, borderTopColor: "#fff" }} />Reviewing…</> : <><Icon name="sparkle" size={16} />Review my resume</>}
        </button>
        {error && <div className="alert" role="alert"><Icon name="alert" size={16} />{error}</div>}
      </div>
    );
  }

  const lvl = review.ats_score >= 75 ? "good" : review.ats_score >= 50 ? "mid" : "low";
  return (
    <>
      <div className="card">
        <div className={`score ${lvl}`}>
          <div className="ring big" style={{ ["--p" as string]: review.ats_score }}><span>{review.ats_score}</span></div>
          <div><b>ATS match score for {goal.role}</b><p className="muted">{review.summary}</p></div>
        </div>
        <div className="fbgrid">
          <div><div className="qlabel" style={{ color: "var(--ok)" }}>Strengths</div><ul>{review.strengths.map((s, k) => <li key={k}>{s}</li>)}</ul></div>
          <div><div className="qlabel" style={{ color: "var(--bad)" }}>Issues to fix</div><ul>{review.issues.map((s, k) => <li key={k}>{s}</li>)}</ul></div>
        </div>
      </div>

      <div className="card">
        <div className="card-title"><Icon name="search" />Missing keywords</div>
        <p className="card-sub">Terms recruiters search for in this role. Add only the ones you can honestly back up.</p>
        <div className="chips">{review.missing_keywords.map((k) => <span key={k} className="chip plain">{k}</span>)}</div>
      </div>

      <div className="card">
        <div className="card-title"><Icon name="edit" />Stronger bullet points</div>
        <p className="card-sub">Replace [metric] with your real numbers before using these.</p>
        {review.rewrites.map((r, k) => (
          <div className="rw" key={k}>
            <div className="rw-before"><span className="qlabel">Before</span>{r.before}</div>
            <div className="rw-after">
              <span className="qlabel">After</span>{r.after}
              <button className="btn sm ghost" onClick={() => copy(r.after, k)}><Icon name="copy" size={14} />{copied === k ? "Copied" : "Copy"}</button>
            </div>
          </div>
        ))}
      </div>

      <div className="actions"><span /><button className="btn" onClick={run} disabled={busy}><Icon name="refresh" size={16} />{busy ? "Reviewing…" : "Review again"}</button></div>
    </>
  );
}
