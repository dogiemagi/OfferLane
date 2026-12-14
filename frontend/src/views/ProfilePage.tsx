import { useState } from "react";
import { changePassword, deleteAccount, updateMe } from "../api";
import Icon from "../Icon";
import type { User } from "../types";
import { ThemeToggle } from "../theme";

export default function ProfilePage({ user, onUser, onLogout, onDeleted }: {
  user: User; onUser: (u: User) => void; onLogout: () => void; onDeleted: () => void;
}) {
  const [name, setName] = useState(user.name);
  const [nameMsg, setNameMsg] = useState("");
  const [cur, setCur] = useState("");
  const [next, setNext] = useState("");
  const [pwMsg, setPwMsg] = useState<{ ok: boolean; t: string } | null>(null);
  const [busy, setBusy] = useState("");

  const saveName = async () => {
    setBusy("name"); setNameMsg("");
    try { onUser(await updateMe(name.trim())); setNameMsg("Saved."); }
    catch (e) { setNameMsg((e as Error).message); }
    finally { setBusy(""); }
  };
  const savePw = async () => {
    if (next.length < 8) return setPwMsg({ ok: false, t: "New password needs at least 8 characters." });
    setBusy("pw"); setPwMsg(null);
    try { await changePassword(cur, next); setCur(""); setNext(""); setPwMsg({ ok: true, t: "Password updated." }); }
    catch (e) { setPwMsg({ ok: false, t: (e as Error).message }); }
    finally { setBusy(""); }
  };
  const remove = async () => {
    if (!window.confirm("Delete your account? All your plans, progress and mock interview history will be permanently deleted. This can't be undone.")) return;
    setBusy("del");
    try { await deleteAccount(); onDeleted(); } catch (e) { window.alert((e as Error).message); setBusy(""); }
  };
  const initials = user.name.split(" ").map((w) => w[0]).slice(0, 2).join("").toUpperCase();

  return (
    <div className="narrow">
      <div className="profile-head">
        <span className="avatar lg">{initials}</span>
        <div><h1>{user.name}</h1><p className="muted">{user.email} · member since {new Date(user.created_at).toLocaleDateString(undefined, { month: "long", year: "numeric" })}</p></div>
      </div>

      <div className="card">
        <div className="card-title"><Icon name="user" />Personal details</div>
        <p className="card-sub">Your name appears on your dashboard.</p>
        <div className="g2">
          <div><label htmlFor="pn">Full name</label><input id="pn" value={name} onChange={(e) => setName(e.target.value)} /></div>
          <div><label htmlFor="pe">Email</label><input id="pe" value={user.email} disabled /></div>
        </div>
        <div className="actions"><span className="muted">{nameMsg}</span>
          <button className="btn primary" onClick={saveName} disabled={busy === "name" || !name.trim() || name.trim() === user.name}>Save changes</button>
        </div>
      </div>

      <div className="card">
        <div className="card-title"><Icon name="edit" />Change password</div>
        <div className="g2">
          <div><label htmlFor="cp">Current password</label><input id="cp" type="password" value={cur} onChange={(e) => setCur(e.target.value)} autoComplete="current-password" /></div>
          <div><label htmlFor="np">New password</label><input id="np" type="password" value={next} onChange={(e) => setNext(e.target.value)} autoComplete="new-password" /></div>
        </div>
        {pwMsg && <div className={pwMsg.ok ? "info" : "alert"} role="status"><Icon name={pwMsg.ok ? "check" : "alert"} size={16} />{pwMsg.t}</div>}
        <div className="actions"><span /><button className="btn" onClick={savePw} disabled={busy === "pw" || !cur || !next}>Update password</button></div>
      </div>

      <div className="card">
        <div className="card-title"><Icon name="moon" />Appearance</div>
        <div className="actions" style={{ marginTop: 8 }}><span className="muted">Light, Night, or follow your device.</span><ThemeToggle /></div>
      </div>

      <div className="card">
        <div className="card-title">Session</div>
        <div className="actions" style={{ marginTop: 8 }}>
          <span className="muted">Log out of this browser.</span>
          <button className="btn" onClick={onLogout}><Icon name="arrowLeft" size={16} />Log out</button>
        </div>
      </div>

      <div className="card danger">
        <div className="card-title">Delete account</div>
        <p className="card-sub">Permanently removes your account, plans, progress and mock history.</p>
        <button className="btn danger-btn" onClick={remove} disabled={busy === "del"}>Delete my account</button>
      </div>
    </div>
  );
}
