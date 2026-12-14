import { useEffect, useState } from "react";
import { collectExperiences, webSearchStatus } from "../api";
import Icon from "../Icon";
import { safeUrl, type Experiences, type Goal } from "../types";
import { CodeBlock } from "./PlanStep";

/* Sites where candidates post the questions they were asked. We link to a search on each,
   so results are always current and come straight from the source. */
const EXPERIENCE_SITES = [
  { name: "Glassdoor", site: "glassdoor.co.in", what: "Interview reviews and questions by company" },
  { name: "AmbitionBox", site: "ambitionbox.com", what: "Indian company interview rounds and questions" },
  { name: "GeeksforGeeks", site: "geeksforgeeks.org", what: "Detailed interview experiences, round by round" },
  { name: "LeetCode Discuss", site: "leetcode.com/discuss", what: "Recent coding questions candidates report" },
  { name: "Reddit", site: "reddit.com", what: "Candid discussions and tips" },
  { name: "YouTube", site: "youtube.com", what: "Mock interviews and experience videos" },
];

type Res = { name: string; url: string; what: string };
const STUDY: Record<string, Res[]> = {
  "Coding and DSA": [
    { name: "LeetCode problems", url: "https://leetcode.com/problemset/", what: "Practise problems by topic and company" },
    { name: "NeetCode practice", url: "https://neetcode.io/practice", what: "Curated interview problem lists with video solutions" },
    { name: "HackerRank interview prep", url: "https://www.hackerrank.com/interview", what: "Timed practice similar to online assessments" },
  ],
  "Role technical": [
    { name: "roadmap.sh", url: "https://roadmap.sh/", what: "Skill roadmaps for every developer role" },
    { name: "MDN Web Docs", url: "https://developer.mozilla.org/", what: "Reference for HTML, CSS and JavaScript" },
    { name: "Python tutorial", url: "https://docs.python.org/3/tutorial/", what: "Official Python tutorial" },
  ],
  "Core CS (OOP, DBMS, OS, CN)": [
    { name: "GeeksforGeeks", url: "https://www.geeksforgeeks.org/", what: "OOP, DBMS, OS and networks articles" },
    { name: "SQLZoo", url: "https://sqlzoo.net/", what: "Interactive SQL practice" },
    { name: "W3Schools SQL", url: "https://www.w3schools.com/sql/", what: "Quick SQL reference with examples" },
  ],
  "System design basics": [
    { name: "System Design Primer", url: "https://github.com/donnemartin/system-design-primer", what: "The most-used free system design guide" },
    { name: "roadmap.sh system design", url: "https://roadmap.sh/system-design", what: "Topic-by-topic system design roadmap" },
  ],
  "AI / ML / LLMs": [
    { name: "Hugging Face courses", url: "https://huggingface.co/learn", what: "Free courses on transformers, LLMs and agents" },
    { name: "fast.ai", url: "https://course.fast.ai/", what: "Practical deep learning course" },
    { name: "DeepLearning.AI short courses", url: "https://www.deeplearning.ai/short-courses/", what: "Short courses on RAG, prompting and agents" },
  ],
  "Aptitude and reasoning": [
    { name: "IndiaBIX", url: "https://www.indiabix.com/", what: "Aptitude and reasoning questions with solutions" },
  ],
  "General HR": [
    { name: "STAR method (search)", url: "https://www.google.com/search?q=STAR+method+interview+answers+examples", what: "Structure behavioural answers" },
  ],
};

const g = (q: string) => `https://www.google.com/search?q=${encodeURIComponent(q)}`;

const host = (u: string) => { try { return new URL(u).hostname.replace(/^www\./, ""); } catch { return u; } };

function Collected({ exp, done }: { exp: Experiences; done?: boolean }) {
  const [round, setRound] = useState("All");
  const rounds = ["All", ...Array.from(new Set(exp.questions.map((q) => q.round).filter(Boolean)))];
  const list = exp.questions.filter((q) => round === "All" || q.round === round);
  return (
    <>
      <div className="card">
        <div className="card-title"><Icon name="building" />What candidates say about {exp.company}</div>
        <p className="card-sub">Collected from {exp.sources.length} pages{exp.collected_at ? ` on ${new Date(exp.collected_at).toLocaleDateString()}` : ""}{done ? "" : ""}.</p>
        <p>{exp.summary}</p>
        {exp.rounds.length > 0 && <><div className="qlabel" style={{ marginTop: 14 }}>Rounds</div><ol className="rounds">{exp.rounds.map((r, i) => <li key={i}>{r}</li>)}</ol></>}
        {exp.tips.length > 0 && <><div className="qlabel" style={{ marginTop: 14 }}>Tips from candidates</div><ul>{exp.tips.map((t, i) => <li key={i}>{t}</li>)}</ul></>}
      </div>

      <div className="card">
        <div className="content-head" style={{ marginBottom: 6 }}>
          <div className="card-title" style={{ margin: 0 }}><Icon name="list" />Questions candidates were asked ({exp.questions.length})</div>
          {rounds.length > 2 && (
            <div className="seg">{rounds.map((r) => <button key={r} role="tab" aria-selected={round === r} onClick={() => setRound(r)}>{r}</button>)}</div>
          )}
        </div>
        {list.map((q, i) => (
          <details className="q" key={i}>
            <summary>{q.round && <span className="badge medium">{q.round}</span>}<span className="qt">{q.q}</span></summary>
            <div className="qbody">
              <div className="qlabel">How to answer</div>
              <p className="model">{q.a}</p>
              {q.code && <CodeBlock code={q.code} lang={q.code_lang} />}
              {safeUrl(q.source_url) && (
                <a className="src" href={safeUrl(q.source_url)} target="_blank" rel="noopener noreferrer"><Icon name="link" size={14} />Reported on {host(q.source_url)}</a>
              )}
            </div>
          </details>
        ))}
      </div>

      <div className="card">
        <div className="card-title"><Icon name="link" />Sources</div>
        <ul className="srcs">
          {exp.sources.filter((s) => safeUrl(s.url)).map((s) => (
            <li key={s.url}><a href={s.url} target="_blank" rel="noopener noreferrer">{s.title}</a><span className="host">{host(s.url)}</span></li>
          ))}
        </ul>
      </div>
    </>
  );
}

export default function Resources({ goal, experiences, onExperiences }: {
  goal: Goal; experiences: Experiences | null; onExperiences: (e: Experiences) => void;
}) {
  const [company, setCompany] = useState(goal.company || experiences?.company || "");
  const [role, setRole] = useState(goal.role);
  const [webOk, setWebOk] = useState<boolean | null>(null);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState("");
  useEffect(() => { webSearchStatus().then((s) => setWebOk(s.web_search)).catch(() => setWebOk(false)); }, []);

  const collect = async () => {
    if (!company.trim()) return setError("Enter a company name first.");
    setBusy(true); setError("");
    try { onExperiences(await collectExperiences(company.trim(), role.trim() || goal.role)); }
    catch (e) { setError((e as Error).message); }
    finally { setBusy(false); }
  };
  const who = [company.trim(), role.trim()].filter(Boolean).join(" ");
  const areas = Object.keys(STUDY).filter((k) => goal.focus.includes(k) || k === "Coding and DSA");

  return (
    <>
      <div className="card collect">
        <div className="card-title"><Icon name="sparkle" />Collect real interview questions</div>
        <p className="card-sub">We search Glassdoor, AmbitionBox, GeeksforGeeks, LeetCode, Reddit and more, then bring the questions candidates reported here, with an answer for each and a link to where it came from.</p>
        <div className="row">
          <input value={company} onChange={(e) => setCompany(e.target.value)} placeholder="Company, e.g. Infosys" aria-label="Company" />
          <input value={role} onChange={(e) => setRole(e.target.value)} placeholder="Role" aria-label="Role" />
          <button className="btn primary" onClick={collect} disabled={busy || webOk === false}>
            {busy ? <><div className="spin" style={{ width: 16, height: 16, borderTopColor: "#fff" }} />Collecting…</> : <><Icon name="search" size={16} />{experiences ? "Refresh" : "Collect"}</>}
          </button>
        </div>
        {webOk === false && (
          <div className="info"><Icon name="alert" size={16} /><span>Web search isn&apos;t set up on the server yet. Add a free <b>TAVILY_API_KEY</b> (from tavily.com) to <code>backend/.env</code> and restart the backend.</span></div>
        )}
        {busy && <p className="hint">Searching several sites and reading the pages. Usually 20–60 seconds.</p>}
        {error && <div className="alert" role="alert"><Icon name="alert" size={16} />{error}</div>}
      </div>

      {experiences && <Collected exp={experiences} />}

      <div className="card">
        <div className="card-title"><Icon name="search" />Search the sites yourself</div>
        <p className="card-sub">Questions and answers that candidates posted after their interviews. Each link opens a live search on that site.</p>
        <div className="g2">
          <div><label htmlFor="rc">Company</label><input id="rc" value={company} onChange={(e) => setCompany(e.target.value)} placeholder="e.g. Zoho, TCS, Amazon" /></div>
          <div><label htmlFor="rr">Role</label><input id="rr" value={role} onChange={(e) => setRole(e.target.value)} /></div>
        </div>
        <div className="res-grid">
          {EXPERIENCE_SITES.map((s) => (
            <a key={s.name} className="res" href={g(`${who} interview questions experience site:${s.site}`)} target="_blank" rel="noopener noreferrer">
              <span className="res-ico"><Icon name="link" size={16} /></span>
              <span><b>{s.name}</b><span className="muted">{s.what}</span></span>
              <Icon name="arrowRight" size={16} />
            </a>
          ))}
        </div>
        <div className="quick">
          <span className="muted">Quick searches:</span>
          {[
            [`${who} interview questions and answers`, "Questions & answers"],
            [`${who} interview experience fresher`, "Fresher experiences"],
            [`${who} coding round questions`, "Coding round"],
            [`${who} HR interview questions`, "HR round"],
            [`${company || role} online assessment pattern`, "Online test pattern"],
          ].map(([q, label]) => <a key={label} className="chip plain" href={g(q)} target="_blank" rel="noopener noreferrer">{label}<Icon name="external" size={12} /></a>)}
        </div>
        <p className="hint">Search results are external sites. Verify recent posts; interview processes change.</p>
      </div>

      <div className="card">
        <div className="card-title"><Icon name="list" />Study resources</div>
        <p className="card-sub">Trusted free resources for your focus areas.</p>
        {areas.map((a) => (
          <div key={a} className="res-area">
            <h4>{a}</h4>
            <div className="res-grid">
              {STUDY[a].map((r) => (
                <a key={r.url} className="res" href={r.url} target="_blank" rel="noopener noreferrer">
                  <span className="res-ico"><Icon name="doc" size={16} /></span>
                  <span><b>{r.name}</b><span className="muted">{r.what}</span></span>
                  <Icon name="arrowRight" size={16} />
                </a>
              ))}
            </div>
          </div>
        ))}
      </div>
    </>
  );
}
