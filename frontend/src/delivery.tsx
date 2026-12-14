import Icon from "./Icon";

/* Delivery check, computed in the browser (instant, free, private):
   filler words, repeated words, pace and STAR structure for behavioural answers. */

const FILLERS = ["um", "uh", "erm", "hmm", "like", "you know", "basically", "actually", "literally", "kind of", "sort of", "i mean", "so yeah", "right"];
const STOP = new Set("the a an and or but to of in on at for with is are was were be been it this that i my me we our you your they them as by from so if then than also have has had do did can will would could should there their about into just very more most".split(" "));
const STAR = {
  Situation: /\b(when i was|during|at my|in my (internship|project|college|team)|the situation|context|back in|while working)\b/i,
  Task: /\b(my (task|role|goal|responsibility)|i was (asked|responsible|assigned)|needed to|had to|the goal was|we wanted)\b/i,
  Action: /\b(i (?:\w+ ){0,2}(built|created|designed|implemented|led|wrote|fixed|analy[sz]ed|decided|organi[sz]ed|added|used|set up|refactored|proposed))\b/i,
  Result: /\b(as a result|result(ed)?|which (led|helped|reduced|improved|increased)|reduc(ed|ing)|improv(ed|ing)|increas(ed|ing)|saved|finally|outcome|learned|%|percent)\b/i,
};
const BEHAVIOURAL = /\b(tell me about a time|describe a (time|situation)|give an example|conflict|challenge|failure|mistake|deadline|disagree|weakness|proud|led a|pressure)\b/i;

export const isBehavioural = (question: string) => BEHAVIOURAL.test(question);

/** Which story tags fit a behavioural question, for suggesting a story. */
const TAG_HINTS: [string, RegExp][] = [
  ["Conflict", /conflict|disagree|difficult (person|teammate)|argument/i], ["Failure", /fail|mistake|wrong|regret/i],
  ["Deadline", /deadline|pressure|time|urgent|tight/i], ["Leadership", /led|lead|leader|took charge|initiative/i],
  ["Teamwork", /team|collaborat|group/i], ["Challenge", /challeng|difficult|problem|obstacle/i],
  ["Learning", /learn|new (skill|technology)|quickly/i], ["Communication", /explain|communicat|convince|present/i],
  ["Initiative", /initiative|on your own|beyond|improv/i], ["Problem solving", /solve|debug|fix|bug|issue/i],
];
export const tagsFor = (question: string) => TAG_HINTS.filter(([, re]) => re.test(question)).map(([t]) => t);

export interface Delivery {
  words: number;
  wpm: number | null;
  fillers: { word: string; n: number }[];
  fillerTotal: number;
  repeated: { word: string; n: number }[];
  star: Record<keyof typeof STAR, boolean> | null;
}

export function analyse(text: string, question: string, seconds?: number): Delivery {
  const lower = ` ${text.toLowerCase().replace(/[^a-z0-9%'\s]/g, " ").replace(/\s+/g, " ")} `;
  const tokens = lower.trim().split(" ").filter(Boolean);
  const fillers = FILLERS.map((f) => ({ word: f, n: (lower.match(new RegExp(` ${f} `, "g")) || []).length })).filter((f) => f.n > 0);
  const counts = new Map<string, number>();
  for (const t of tokens) if (t.length > 3 && !STOP.has(t)) counts.set(t, (counts.get(t) || 0) + 1);
  const repeated = [...counts].filter(([, n]) => n > 3).sort((a, b) => b[1] - a[1]).slice(0, 4).map(([word, n]) => ({ word, n }));
  const star = BEHAVIOURAL.test(question)
    ? (Object.fromEntries(Object.entries(STAR).map(([k, re]) => [k, re.test(text)])) as Delivery["star"])
    : null;
  return {
    words: tokens.length,
    wpm: seconds && seconds > 5 ? Math.round((tokens.length / seconds) * 60) : null,
    fillers, fillerTotal: fillers.reduce((a, f) => a + f.n, 0), repeated, star,
  };
}

/** Compact card showing the delivery check, with one plain tip per issue. */
export function DeliveryCard({ d }: { d: Delivery }) {
  if (d.words < 8) return null;
  const tips: string[] = [];
  if (d.words < 60) tips.push("Your answer is short. Most answers land best at 80–200 words (about 1–2 minutes).");
  if (d.words > 260) tips.push("Your answer is long. Trim to the 2–3 strongest points.");
  if (d.fillerTotal >= 3) tips.push(`Cut filler words like "${d.fillers[0].word}". Pause silently instead.`);
  if (d.repeated.length) tips.push(`You repeat "${d.repeated[0].word}" ${d.repeated[0].n} times. Vary your wording.`);
  if (d.wpm && d.wpm > 170) tips.push("You're speaking fast. Aim for 120–160 words per minute.");
  if (d.wpm && d.wpm < 100) tips.push("Your pace is slow. Aim for 120–160 words per minute.");
  if (d.star) {
    const missing = Object.entries(d.star).filter(([, v]) => !v).map(([k]) => k);
    if (missing.length) tips.push(`For this behavioural question, add the STAR part${missing.length > 1 ? "s" : ""} you're missing: ${missing.join(", ")}.`);
  }
  return (
    <div className="delivery">
      <div className="dl-head"><Icon name="mic" size={15} /><b>Delivery check</b><span className="muted">instant · not sent anywhere</span></div>
      <div className="dl-stats">
        <span><b>{d.words}</b> words</span>
        {d.wpm !== null && <span><b>{d.wpm}</b> wpm</span>}
        <span className={d.fillerTotal >= 3 ? "warn" : ""}><b>{d.fillerTotal}</b> filler words</span>
        {d.star && <span className="star">STAR {Object.entries(d.star).map(([k, v]) => <i key={k} className={v ? "on" : ""} title={`${k}: ${v ? "found" : "missing"}`}>{k[0]}</i>)}</span>}
      </div>
      {tips.length > 0 ? <ul>{tips.map((t, i) => <li key={i}>{t}</li>)}</ul> : <p className="ok-line"><Icon name="check" size={14} />Clear and well paced. Nice.</p>}
    </div>
  );
}
