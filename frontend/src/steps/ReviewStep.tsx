import { useState } from "react";
import Icon from "../Icon";
import { LEVELS, type Level, type Profile } from "../types";

interface Props { profile: Profile; onBack: () => void; onNext: (p: Profile) => void }

export default function ReviewStep({ profile, onBack, onNext }: Props) {
  const [p, setP] = useState<Profile>(profile);
  const [skill, setSkill] = useState("");
  const set = <K extends keyof Profile>(k: K, v: Profile[K]) => setP({ ...p, [k]: v });

  const addSkill = () => {
    const v = skill.trim();
    if (v && !p.skills.some((s) => s.toLowerCase() === v.toLowerCase())) set("skills", [...p.skills, v]);
    setSkill("");
  };

  return (
    <section>
      <div className="head">
        <h1>Review your details</h1>
        <p>Check what we read from your resume and fix anything that's wrong or missing. Your plan is built from these details.</p>
      </div>

      <div className="card">
        <div className="card-title"><Icon name="user" />Profile</div>
        <div className="card-sub">Basic information</div>
        <div className="g2">
          <div><label htmlFor="name">Full name</label><input id="name" value={p.name} onChange={(e) => set("name", e.target.value)} /></div>
          <div>
            <label htmlFor="level">Experience level</label>
            <select id="level" value={p.level} onChange={(e) => set("level", e.target.value as Level)}>
              {LEVELS.map((l) => <option key={l}>{l}</option>)}
            </select>
          </div>
        </div>
        <label htmlFor="edu">Education</label>
        <input id="edu" value={p.education} onChange={(e) => set("education", e.target.value)} placeholder="Degree, college, year, score" />
      </div>

      <div className="card">
        <div className="card-title"><Icon name="sparkle" />Skills</div>
        <div className="card-sub">Interview questions will cover each of these.</div>
        <div className="chips">
          {p.skills.length === 0 && <span className="muted">No skills yet. Add some below.</span>}
          {p.skills.map((s) => (
            <span className="chip" key={s}>
              {s}
              <button aria-label={`Remove ${s}`} onClick={() => set("skills", p.skills.filter((x) => x !== s))}><Icon name="x" size={12} /></button>
            </span>
          ))}
        </div>
        <div className="row">
          <input value={skill} placeholder="Add a skill and press Enter" aria-label="Add a skill" onChange={(e) => setSkill(e.target.value)}
            onKeyDown={(e) => { if (e.key === "Enter") { e.preventDefault(); addSkill(); } }} />
          <button className="btn" onClick={addSkill}><Icon name="plus" size={16} />Add</button>
        </div>
      </div>

      <div className="card">
        <div className="card-title"><Icon name="building" />Experience and projects</div>
        <div className="card-sub">One item per line works best.</div>
        <label htmlFor="exp">Internships and experience</label>
        <textarea id="exp" value={p.experience} onChange={(e) => set("experience", e.target.value)} />
        <label htmlFor="proj">Projects</label>
        <textarea id="proj" value={p.projects} onChange={(e) => set("projects", e.target.value)} />
      </div>

      <div className="actions">
        <button className="btn" onClick={onBack}><Icon name="arrowLeft" size={16} />Upload a different resume</button>
        <button className="btn primary" onClick={() => onNext(p)}>Looks good, continue<Icon name="arrowRight" size={16} /></button>
      </div>
    </section>
  );
}
