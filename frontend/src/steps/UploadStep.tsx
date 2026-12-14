import { useRef, useState } from "react";
import { uploadResume } from "../api";
import Icon from "../Icon";
import type { ExtractedProfile } from "../types";

export default function UploadStep({ onDone }: { onDone: (p: ExtractedProfile) => void }) {
  const input = useRef<HTMLInputElement>(null);
  const [over, setOver] = useState(false);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState("");
  const [paste, setPaste] = useState("");
  const [showPaste, setShowPaste] = useState(false);

  async function send(file: File) {
    setError(""); setBusy(true);
    try { onDone(await uploadResume(file)); }
    catch (e) { setError((e as Error).message); }
    finally { setBusy(false); }
  }
  const open = () => !busy && input.current?.click();
  function usePaste() {
    if (paste.trim().length < 80) return setError("That looks too short for a resume.");
    send(new File([paste], "resume.txt", { type: "text/plain" }));
  }

  return (
    <section>
      <div className="head">
        <h1>Prepare for your interview</h1>
        <p>Upload your resume. We'll read your skills and projects and build a study plan for the role you want.</p>
      </div>

      <div className="card">
        <div
          className={"drop" + (over ? " over" : "")}
          role="button" tabIndex={0} aria-label="Choose resume file" aria-disabled={busy}
          onClick={open}
          onKeyDown={(e) => { if (e.key === "Enter" || e.key === " ") { e.preventDefault(); open(); } }}
          onDragOver={(e) => { e.preventDefault(); setOver(true); }}
          onDragLeave={() => setOver(false)}
          onDrop={(e) => { e.preventDefault(); setOver(false); const f = e.dataTransfer.files[0]; if (f && !busy) send(f); }}
        >
          <div className="ico"><Icon name="upload" size={24} /></div>
          <b>Drop your resume here, or browse</b>
          <span className="muted">PDF or TXT, up to 5 MB. Scanned PDFs are supported.</span>
        </div>
        <input ref={input} type="file" accept=".pdf,.txt,.md" hidden onChange={(e) => { const f = e.target.files?.[0]; if (f) send(f); e.target.value = ""; }} />

        <div className="or">or</div>
        {!showPaste ? (
          <button className="btn block" onClick={() => setShowPaste(true)} disabled={busy}><Icon name="file" size={16} />Paste resume text</button>
        ) : (
          <>
            <label htmlFor="paste">Resume text</label>
            <textarea id="paste" rows={7} value={paste} onChange={(e) => setPaste(e.target.value)} placeholder="Paste the full text of your resume" />
            <div className="actions"><span /><button className="btn primary" onClick={usePaste} disabled={busy}>Continue<Icon name="arrowRight" size={16} /></button></div>
          </>
        )}

        {busy && (
          <div className="loading"><div className="spin" /><div><b>Reading your resume</b><span>Usually 5–30 seconds</span></div></div>
        )}
        {error && <div className="alert" role="alert"><Icon name="alert" size={16} />{error}</div>}
      </div>
    </section>
  );
}
