import { useState } from "react";
import { login, register } from "../api";
import Icon from "../Icon";
import type { User } from "../types";
import { BRAND, Logo } from "../brand";
import { ThemeToggle } from "../theme";

const POINTS = [
  { icon: "file", text: "Reads your resume and builds a plan around your own skills and projects" },
  { icon: "list", text: "Detailed questions for technical, managerial and HR rounds, plus company-specific ones" },
  { icon: "play", text: "Timed mock interviews, flashcards, quizzes and answer feedback" },
  { icon: "doc", text: "Resume review with an ATS score and stronger bullet points" },
];

export default function AuthScreen({ onAuthed, initialMode = "login" }: { onAuthed: (u: User) => void; initialMode?: "login" | "signup" }) {
  const [mode, setMode] = useState<"login" | "signup">(initialMode);
  const [name, setName] = useState("");
  const [email, setEmail] = useState("");
  const [password, setPassword] = useState("");
  const [show, setShow] = useState(false);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState("");

  async function submit(e: React.FormEvent) {
    e.preventDefault();
    setError("");
    if (mode === "signup" && password.length < 8) return setError("Use at least 8 characters for your password.");
    setBusy(true);
    try { onAuthed(mode === "login" ? await login(email, password) : await register(name, email, password)); }
    catch (err) { setError((err as Error).message); }
    finally { setBusy(false); }
  }

  return (
    <div className="auth">
      <section className="auth-pitch">
        <button className="linkish" onClick={() => { window.location.hash = "/"; }} aria-label={`${BRAND.name} home`}><Logo /></button>
        <h1>{BRAND.tagline}</h1>
        <p className="muted-lg">{BRAND.pitch}</p>
        <ul className="points">
          {POINTS.map((p) => <li key={p.text}><span className="pi"><Icon name={p.icon} size={16} /></span>{p.text}</li>)}
        </ul>
      </section>

      <section className="auth-card card">
        <div className="auth-theme"><ThemeToggle /></div>
        <div className="seg full" role="tablist">
          <button role="tab" aria-selected={mode === "login"} onClick={() => { setMode("login"); setError(""); window.history.replaceState(null, "", "#/login"); }}>Log in</button>
          <button role="tab" aria-selected={mode === "signup"} onClick={() => { setMode("signup"); setError(""); window.history.replaceState(null, "", "#/signup"); }}>Create account</button>
        </div>
        <h2>{mode === "login" ? "Welcome back" : "Create your account"}</h2>
        <p className="card-sub">{mode === "login" ? `Log in to continue preparing with ${BRAND.name}.` : "Free. Your plans and progress are saved to your account."}</p>
        <form onSubmit={submit} noValidate>
          {mode === "signup" && (
            <>
              <label htmlFor="n">Full name</label>
              <input id="n" value={name} onChange={(e) => setName(e.target.value)} autoComplete="name" required />
            </>
          )}
          <label htmlFor="e">Email</label>
          <input id="e" type="email" value={email} onChange={(e) => setEmail(e.target.value)} autoComplete="email" required />
          <label htmlFor="p">Password</label>
          <div className="pw">
            <input id="p" type={show ? "text" : "password"} value={password} onChange={(e) => setPassword(e.target.value)}
              autoComplete={mode === "login" ? "current-password" : "new-password"} required />
            <button type="button" className="btn ghost sm" onClick={() => setShow(!show)}>{show ? "Hide" : "Show"}</button>
          </div>
          {mode === "signup" && <p className="hint">At least 8 characters.</p>}
          {error && <div className="alert" role="alert"><Icon name="alert" size={16} />{error}</div>}
          <button className="btn primary block" style={{ marginTop: 20 }} disabled={busy}>
            {busy ? "Please wait…" : mode === "login" ? "Log in" : "Create account"}
          </button>
          {mode === "signup" && (
            <p className="hint legal">By creating an account you agree to our <a href="#/terms">Terms of use</a> and <a href="#/privacy">Privacy policy</a>.</p>
          )}
        </form>
        <p className="auth-links"><a href="#/"><Icon name="arrowLeft" size={14} />Back to home</a><a href="#/help"><Icon name="help" size={14} />Help</a></p>
      </section>
    </div>
  );
}
