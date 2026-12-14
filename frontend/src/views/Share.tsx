import { useEffect, useState } from "react";
import { createShare, getReport, getShare, revokeShare } from "../api";
import Icon from "../Icon";
import { BRAND, Logo } from "../brand";
import type { PublicReport } from "../types";

const linkFor = (token: string) => `${window.location.origin}${window.location.pathname}#/r/${token}`;

/** Sidebar panel: create, copy or turn off a read-only progress link for this plan. */
export function SharePanel({ planId }: { planId: number }) {
  const [token, setToken] = useState<string | null | undefined>(undefined);
  const [busy, setBusy] = useState(false);
  const [copied, setCopied] = useState(false);
  const [error, setError] = useState("");
  useEffect(() => { getShare(planId).then((s) => setToken(s.token)).catch(() => setToken(null)); }, [planId]);

  const run = async (fn: () => Promise<{ token: string | null }>) => {
    setBusy(true); setError("");
    try { setToken((await fn()).token); } catch (e) { setError((e as Error).message); } finally { setBusy(false); }
  };
  const copy = async () => {
    if (!token) return;
    try { await navigator.clipboard.writeText(linkFor(token)); setCopied(true); setTimeout(() => setCopied(false), 1500); } catch { /* ignore */ }
  };

  if (token === undefined) return null;
  return (
    <div className="share-panel">
      <p className="muted">Share a read-only progress report with a mentor or placement cell. It shows your progress and mock scores, never your resume or answers.</p>
      {token ? (
        <>
          <input readOnly value={linkFor(token)} aria-label="Share link" onFocus={(e) => e.currentTarget.select()} />
          <div className="share-actions">
            <button className="btn sm primary" onClick={copy}><Icon name="copy" size={14} />{copied ? "Copied" : "Copy link"}</button>
            <a className="btn sm" href={`#/r/${token}`}><Icon name="external" size={14} />Preview</a>
            <button className="btn sm ghost" onClick={() => run(() => revokeShare(planId))} disabled={busy}>Turn off</button>
          </div>
        </>
      ) : (
        <button className="btn sm primary" onClick={() => run(() => createShare(planId))} disabled={busy}><Icon name="link" size={14} />Create share link</button>
      )}
      {error && <div className="alert" role="alert"><Icon name="alert" size={16} />{error}</div>}
    </div>
  );
}

/** Public, no-login report page at #/r/{token}. */
export function ReportPage({ token }: { token: string }) {
  const [r, setR] = useState<PublicReport | null>(null);
  const [error, setError] = useState("");
  useEffect(() => { getReport(token).then(setR).catch((e) => setError(e.message)); }, [token]);

  if (error) return <div className="narrow"><div className="card empty"><div className="drop-ico"><Icon name="alert" size={24} /></div><h2>Report not available</h2><p className="muted">{error}</p><a className="btn" href="#/">Go to {BRAND.name}</a></div></div>;
  if (!r) return <div className="loading"><div className="spin" /><div><b>Loading report</b></div></div>;
  const pct = r.total ? Math.round((r.ready / r.total) * 100) : 0;
  const best = r.mocks.length ? Math.max(...r.mocks.map((m) => m.overall)) : null;

  return (
    <div className="narrow report">
      <div className="report-head">
        <Logo size={28} />
        <span className="muted">Progress report · updated {new Date(r.updated_at).toLocaleDateString()}</span>
      </div>
      <div className="card report-hero">
        <div>
          <h1>{r.name}'s interview prep</h1>
          <p className="muted">{r.role}{r.company ? ` at ${r.company}` : ""} · {r.day > r.total_days ? "Plan complete" : `Day ${r.day} of ${r.total_days}`}</p>
        </div>
        <div className="ring big" style={{ ["--p" as string]: pct }}><span>{pct}%</span></div>
      </div>

      <div className="stats report-stats">
        <div className="card stat"><div className="stat-ico"><Icon name="check" size={18} /></div><div><div className="stat-val">{r.ready}/{r.total}</div><div className="stat-lbl">Questions ready</div></div></div>
        <div className="card stat"><div className="stat-ico"><Icon name="play" size={18} /></div><div><div className="stat-val">{r.mocks.length}</div><div className="stat-lbl">Mock interviews</div></div></div>
        <div className="card stat"><div className="stat-ico"><Icon name="target" size={18} /></div><div><div className="stat-val">{best ?? "–"}</div><div className="stat-lbl">Best mock score</div></div></div>
        <div className="card stat"><div className="stat-ico"><Icon name="doc" size={18} /></div><div><div className="stat-val">{r.stories}</div><div className="stat-lbl">STAR stories</div></div></div>
      </div>

      <div className="card">
        <div className="card-title">Readiness by area</div>
        {r.sections.map((s) => {
          const p = s.total ? Math.round((s.ready / s.total) * 100) : 0;
          return (
            <div className="rs-row" key={s.title}>
              <span className="rs-name">{s.title}</span>
              <span className="bar"><i style={{ width: `${p}%` }} /></span>
              <span className="rs-num">{s.ready}/{s.total}</span>
            </div>
          );
        })}
      </div>

      {r.mocks.length > 0 && (
        <div className="card">
          <div className="card-title">Mock interview scores</div>
          <div className="trend">
            {r.mocks.map((m) => <span key={m.id} className={m.overall >= 70 ? "good" : m.overall >= 45 ? "mid" : "low"} style={{ height: `${Math.max(6, m.overall)}%` }} title={`${m.overall}/100 on ${new Date(m.created_at).toLocaleDateString()}`} />)}
          </div>
        </div>
      )}
      <p className="muted report-foot">Shared from {BRAND.name}. This report shows progress only; it never includes the candidate's resume or answers.</p>
    </div>
  );
}
