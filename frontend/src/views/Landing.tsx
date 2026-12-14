import Icon from "../Icon";
import { BRAND } from "../brand";

const FEATURES = [
  { icon: "file", title: "Built from your resume", text: "Upload a PDF. We read your skills, projects and internships, and every question is tailored to them." },
  { icon: "search", title: "Real questions, with sources", text: "We collect what candidates were actually asked at your target company and link to where each one came from." },
  { icon: "list", title: "Every round covered", text: "Technical, coding with code snippets, managerial and HR questions, each with a model answer and follow-ups." },
  { icon: "play", title: "Timed mock interviews", text: "Answer by typing or speaking. Get a score out of 100, your weak areas and what to do next." },
  { icon: "cards", title: "Flashcards and quizzes", text: "Revise key points fast and test yourself with multiple-choice quizzes generated from your plan." },
  { icon: "doc", title: "Resume review", text: "See your ATS match score for the role, the keywords you're missing, and stronger bullet points." },
];

const STEPS = [
  { n: "1", title: "Upload your resume", text: "PDF or text. Check and correct what we read in under a minute." },
  { n: "2", title: "Pick your role and company", text: "Choose your interview date and the areas you want to focus on." },
  { n: "3", title: "Prepare and practise", text: "Follow your day-by-day plan, collect real questions and take mock interviews." },
];

export default function Landing({ onSignup, onLogin }: { onSignup: () => void; onLogin: () => void }) {
  return (
    <div className="landing">
      <section className="hero">
        <div className="hero-in">
          <div className="hero-copy">
            <span className="eyebrow-pill"><Icon name="sparkle" size={14} />AI interview preparation for freshers</span>
            <h1>{BRAND.tagline}</h1>
            <p className="lead">{BRAND.pitch}</p>
            <div className="hero-cta">
              <button className="btn primary lg" onClick={onSignup}>Get started free<Icon name="arrowRight" size={16} /></button>
              <button className="btn lg on-dark" onClick={onLogin}>Log in</button>
            </div>
            <p className="hero-note"><Icon name="check" size={14} />Free account · No card needed</p>
          </div>

          {/* Product preview drawn in HTML, a simplified view of the real dashboard */}
          <div className="preview" aria-hidden="true">
            <div className="pv-top"><span /><span /><span /></div>
            <div className="pv-body">
              <div className="pv-side">
                <div className="pv-ring"><b>64%</b></div>
                {["Study plan", "Questions", "Mock interview", "Flashcards", "Resume review"].map((t, i) => (
                  <div key={t} className={"pv-nav" + (i === 1 ? " on" : "")}>{t}</div>
                ))}
              </div>
              <div className="pv-main">
                <div className="pv-h">Interview questions</div>
                {[
                  ["Easy", "Tell me about your final-year project"],
                  ["Medium", "Explain INNER vs LEFT JOIN with an example"],
                  ["Hard", "Design a URL shortener for 1M users"],
                ].map(([d, q]) => (
                  <div key={q} className="pv-q"><span className={"badge " + d.toLowerCase()}>{d}</span>{q}</div>
                ))}
                <div className="pv-code">SELECT dept, COUNT(*)<br />FROM employees<br />GROUP BY dept;</div>
                <div className="pv-src"><Icon name="link" size={12} />Reported on geeksforgeeks.org</div>
              </div>
            </div>
          </div>
        </div>
      </section>

      <section className="band" id="features">
        <div className="band-in">
          <div className="section-head">
            <h2>Everything you need for the interview, in one place</h2>
            <p>Stop jumping between ten tabs. {BRAND.name} brings your plan, questions, practice and feedback together.</p>
          </div>
          <div className="feature-grid">
            {FEATURES.map((f) => (
              <div className="feature" key={f.title}>
                <span className="f-ico"><Icon name={f.icon} size={20} /></span>
                <h3>{f.title}</h3>
                <p>{f.text}</p>
              </div>
            ))}
          </div>
        </div>
      </section>

      <section className="band alt" id="how">
        <div className="band-in">
          <div className="section-head"><h2>How it works</h2><p>From resume to ready in three steps.</p></div>
          <div className="steps3">
            {STEPS.map((s) => (
              <div className="step3" key={s.n}><span className="n">{s.n}</span><h3>{s.title}</h3><p>{s.text}</p></div>
            ))}
          </div>
        </div>
      </section>

      <section className="band cta-band">
        <div className="band-in cta-in">
          <div><h2>Your next interview could be the one.</h2><p>Create your free account and build your plan in minutes.</p></div>
          <button className="btn primary lg accent" onClick={onSignup}>Create free account<Icon name="arrowRight" size={16} /></button>
        </div>
      </section>
    </div>
  );
}
