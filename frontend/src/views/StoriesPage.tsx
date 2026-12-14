import { useEffect, useState } from "react";
import { createStory, deleteStory, draftStory, listStories, updateStory } from "../api";
import Icon from "../Icon";
import { STORY_TAGS, type Story, type StoryFields } from "../types";

const EMPTY: StoryFields = { title: "", situation: "", task: "", action: "", result: "", tags: [] };
const PARTS: { k: keyof Omit<StoryFields, "title" | "tags">; label: string; hint: string }[] = [
  { k: "situation", label: "Situation", hint: "Where and when? Set the scene in 1–2 sentences." },
  { k: "task", label: "Task", hint: "What did you need to achieve?" },
  { k: "action", label: "Action", hint: "What did YOU do, step by step? Use “I”, not “we”." },
  { k: "result", label: "Result", hint: "What happened? Add a number if you can, and what you learned." },
];

export const storyText = (s: StoryFields) => [s.situation, s.task, s.action, s.result].filter(Boolean).join(" ");
const complete = (s: StoryFields) => PARTS.filter((p) => s[p.k].trim().length > 10).length;

function Editor({ initial, onSaved, onCancel }: { initial: Story | null; onSaved: () => void; onCancel: () => void }) {
  const [s, setS] = useState<StoryFields>(initial ? { ...initial } : EMPTY);
  const [notes, setNotes] = useState("");
  const [gaps, setGaps] = useState<string[]>([]);
  const [busy, setBusy] = useState<"" | "ai" | "save">("");
  const [error, setError] = useState("");
  const set = <K extends keyof StoryFields>(k: K, v: StoryFields[K]) => setS({ ...s, [k]: v });

  const ai = async (mode: "draft" | "polish") => {
    const input = mode === "draft" ? notes : `${s.title}\nSituation: ${s.situation}\nTask: ${s.task}\nAction: ${s.action}\nResult: ${s.result}`;
    if (input.trim().length < 15) return setError(mode === "draft" ? "Write a few sentences about what happened first." : "Fill in the story first.");
    setBusy("ai"); setError("");
    try {
      const d = await draftStory(input, mode);
      setS({ title: d.title, situation: d.situation, task: d.task, action: d.action, result: d.result, tags: d.tags });
      setGaps(d.gaps);
    } catch (e) { setError((e as Error).message); }
    finally { setBusy(""); }
  };
  const save = async () => {
    if (s.title.trim().length < 2) return setError("Give your story a short title.");
    setBusy("save"); setError("");
    try { if (initial) await updateStory(initial.id, s); else await createStory(s); onSaved(); }
    catch (e) { setError((e as Error).message); setBusy(""); }
  };

  return (
    <div className="card story-editor">
      <div className="content-head" style={{ marginBottom: 8 }}>
        <div className="card-title" style={{ margin: 0 }}><Icon name="edit" />{initial ? "Edit story" : "New story"}</div>
        <button className="btn ghost sm" onClick={onCancel}><Icon name="x" size={15} />Close</button>
      </div>

      {!initial && (
        <div className="ai-box">
          <label htmlFor="notes">Describe what happened, in your own words</label>
          <textarea id="notes" rows={3} value={notes} onChange={(e) => setNotes(e.target.value)}
            placeholder="e.g. In my internship our chatbot search was slow. I changed the chunk size, added caching and a reranker. It got much faster and we used it in the client demo." />
          <button className="btn" onClick={() => ai("draft")} disabled={!!busy}>
            {busy === "ai" ? <><div className="spin" style={{ width: 16, height: 16 }} />Writing…</> : <><Icon name="sparkle" size={16} />Turn into a STAR story</>}
          </button>
        </div>
      )}

      <label htmlFor="st">Title</label>
      <input id="st" value={s.title} onChange={(e) => set("title", e.target.value)} placeholder="e.g. Fixing slow chatbot search" />
      <div className="star-grid">
        {PARTS.map((p) => (
          <div key={p.k}>
            <label htmlFor={p.k}><span className="star-letter">{p.label[0]}</span>{p.label}</label>
            <textarea id={p.k} rows={p.k === "action" ? 5 : 3} value={s[p.k]} onChange={(e) => set(p.k, e.target.value)} placeholder={p.hint} />
          </div>
        ))}
      </div>

      <label>Questions this story answers</label>
      <div className="pick">
        {STORY_TAGS.map((t) => (
          <button key={t} type="button" aria-pressed={s.tags.includes(t)}
            onClick={() => set("tags", s.tags.includes(t) ? s.tags.filter((x) => x !== t) : [...s.tags, t])}>
            {s.tags.includes(t) && <Icon name="check" size={13} />}{t}
          </button>
        ))}
      </div>

      {gaps.length > 0 && (
        <div className="avoid" style={{ marginTop: 14 }}><Icon name="alert" size={16} />
          <span><b>Make it stronger:</b> replace each [add: …] with your real detail. Missing: {gaps.join("; ")}.</span>
        </div>
      )}
      {error && <div className="alert" role="alert"><Icon name="alert" size={16} />{error}</div>}

      <div className="actions">
        {initial ? <button className="btn" onClick={() => ai("polish")} disabled={!!busy}><Icon name="sparkle" size={16} />{busy === "ai" ? "Polishing…" : "Polish with AI"}</button> : <span />}
        <button className="btn primary" onClick={save} disabled={!!busy}><Icon name="check" size={16} />{busy === "save" ? "Saving…" : "Save story"}</button>
      </div>
    </div>
  );
}

export default function StoriesPage() {
  const [items, setItems] = useState<Story[] | null>(null);
  const [editing, setEditing] = useState<Story | "new" | null>(null);
  const [filter, setFilter] = useState("All");
  const [error, setError] = useState("");

  const load = () => listStories().then(setItems).catch((e) => setError(e.message));
  useEffect(() => { load(); }, []);

  const remove = async (s: Story) => {
    if (!window.confirm(`Delete "${s.title}"? This can't be undone.`)) return;
    try { await deleteStory(s.id); load(); } catch (e) { setError((e as Error).message); }
  };

  const covered = new Set(items?.flatMap((s) => s.tags) ?? []);
  const shown = (items ?? []).filter((s) => filter === "All" || s.tags.includes(filter));

  return (
    <div className="stories-page">
      <div className="content-head">
        <div>
          <h1>My STAR stories</h1>
          <p>Prepare 5–8 real stories once, then reuse them for any "Tell me about a time…" question. Situation, Task, Action, Result.</p>
        </div>
        {!editing && <button className="btn primary" onClick={() => setEditing("new")}><Icon name="plus" size={16} />New story</button>}
      </div>

      {error && <div className="alert" role="alert"><Icon name="alert" size={16} />{error}</div>}
      {editing && <Editor initial={editing === "new" ? null : editing} onCancel={() => setEditing(null)} onSaved={() => { setEditing(null); load(); }} />}

      {items && (
        <div className="card coverage">
          <div className="card-title"><Icon name="target" />Coverage</div>
          <p className="card-sub">Behavioural question types your stories can answer. Aim to cover most of them.</p>
          <div className="cov-tags">
            {STORY_TAGS.map((t) => <span key={t} className={covered.has(t) ? "on" : ""}>{covered.has(t) ? <Icon name="check" size={13} /> : null}{t}</span>)}
          </div>
        </div>
      )}

      {items === null ? (
        <div className="loading"><div className="spin" /><div><b>Loading your stories</b></div></div>
      ) : items.length === 0 && !editing ? (
        <div className="card empty">
          <div className="drop-ico"><Icon name="doc" size={24} /></div>
          <h2>No stories yet</h2>
          <p className="muted">Think of a project, internship task, team conflict or deadline you handled. Describe it in a few lines and we'll shape it into a STAR story.</p>
          <button className="btn primary" onClick={() => setEditing("new")}><Icon name="plus" size={16} />Write your first story</button>
        </div>
      ) : (
        <>
          {items.length > 0 && (
            <div className="seg filter-seg" role="tablist">
              {["All", ...STORY_TAGS.filter((t) => covered.has(t))].map((t) => (
                <button key={t} role="tab" aria-selected={filter === t} onClick={() => setFilter(t)}>{t}</button>
              ))}
            </div>
          )}
          <div className="story-list">
            {shown.map((s) => (
              <details key={s.id} className="q story">
                <summary>
                  <span className="badge easy">{complete(s)}/4</span>
                  <span className="qt">{s.title}<span className="story-tags">{s.tags.map((t) => <i key={t}>{t}</i>)}</span></span>
                </summary>
                <div className="qbody">
                  {PARTS.map((p) => s[p.k] && (
                    <div key={p.k} className="star-row"><span className="star-letter">{p.label[0]}</span><p>{s[p.k]}</p></div>
                  ))}
                  <div className="qfoot">
                    <span className="muted">{storyText(s).split(/\s+/).length} words · about {Math.max(1, Math.round(storyText(s).split(/\s+/).length / 140))} min to tell</span>
                    <div style={{ display: "flex", gap: 8 }}>
                      <button className="btn sm" onClick={() => { setEditing(s); window.scrollTo(0, 0); }}><Icon name="edit" size={14} />Edit</button>
                      <button className="btn sm ghost" onClick={() => remove(s)}><Icon name="x" size={14} />Delete</button>
                    </div>
                  </div>
                </div>
              </details>
            ))}
          </div>
        </>
      )}
    </div>
  );
}
