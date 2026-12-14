import { useEffect, useRef, useState } from "react";
import Icon from "./Icon";

/* Browser speech APIs: SpeechRecognition (Chrome, Edge, Safari) and speechSynthesis (all modern browsers). */
// eslint-disable-next-line @typescript-eslint/no-explicit-any
const SR: any = typeof window !== "undefined" && ((window as any).SpeechRecognition || (window as any).webkitSpeechRecognition);
export const canListen = !!SR;
export const canSpeak = typeof window !== "undefined" && "speechSynthesis" in window;

export function speak(text: string) {
  if (!canSpeak) return;
  window.speechSynthesis.cancel();
  const u = new SpeechSynthesisUtterance(text);
  u.rate = 0.98;
  window.speechSynthesis.speak(u);
}
export function stopSpeaking() { if (canSpeak) window.speechSynthesis.cancel(); }

/** Read-aloud button for a question. */
export function SpeakButton({ text }: { text: string }) {
  if (!canSpeak) return null;
  return (
    <button type="button" className="btn sm ghost" onClick={() => speak(text)} title="Read the question aloud">
      <Icon name="volume" size={15} />Listen
    </button>
  );
}

/**
 * Microphone button that appends what you say to a text value.
 * Final results are appended; interim words show live until confirmed.
 */
export function MicButton({ value, onChange, disabled }: { value: string; onChange: (v: string) => void; disabled?: boolean }) {
  const [on, setOn] = useState(false);
  const [error, setError] = useState("");
  // eslint-disable-next-line @typescript-eslint/no-explicit-any
  const rec = useRef<any>(null);
  const base = useRef(value);
  const latest = useRef(onChange);
  latest.current = onChange;

  useEffect(() => () => rec.current?.abort(), []);
  if (!canListen) return null;

  const start = () => {
    setError("");
    const r = new SR();
    r.lang = "en-IN";
    r.continuous = true;
    r.interimResults = true;
    base.current = value ? value.replace(/\s*$/, " ") : "";
    // eslint-disable-next-line @typescript-eslint/no-explicit-any
    r.onresult = (e: any) => {
      let finalText = "", interim = "";
      for (let i = 0; i < e.results.length; i++) {
        const t = e.results[i][0].transcript;
        if (e.results[i].isFinal) finalText += t; else interim += t;
      }
      latest.current((base.current + finalText + interim).replace(/\s+/g, " ").trimStart());
    };
    // eslint-disable-next-line @typescript-eslint/no-explicit-any
    r.onerror = (e: any) => {
      setError(e.error === "not-allowed" ? "Microphone permission was denied." : e.error === "no-speech" ? "" : "Voice input stopped.");
    };
    r.onend = () => setOn(false);
    rec.current = r;
    r.start();
    setOn(true);
  };
  const stop = () => rec.current?.stop();

  return (
    <span className="mic-wrap">
      <button type="button" className={"btn sm" + (on ? " rec" : "")} onClick={on ? stop : start} disabled={disabled}
        aria-pressed={on} title={on ? "Stop recording" : "Answer by voice"}>
        <Icon name="mic" size={15} />{on ? "Stop" : "Speak"}
      </button>
      {error && <span className="muted">{error}</span>}
    </span>
  );
}
