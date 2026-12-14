import type { Goal, StudyPlan } from "./types";

export type Format = "pdf" | "word" | "markdown" | "text";

const esc = (s: string) => s.replace(/[&<>"']/g, (c) => ({ "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;", "'": "&#39;" }[c]!));
const title = (goal: Goal) => `Interview prep plan: ${goal.role}${goal.company ? ` at ${goal.company}` : ""}`;
const fileBase = (goal: Goal) => `interview-prep-${(goal.company || goal.role).toLowerCase().replace(/[^a-z0-9]+/g, "-").replace(/^-|-$/g, "")}`;

export function toMarkdown(plan: StudyPlan, goal: Goal) {
  const days = plan.plan.map((d) => `### ${d.day}: ${d.focus}\n${d.tasks.map((t) => `- ${t}`).join("\n")}`).join("\n\n");
  const qs = plan.sections.map((s) =>
    `## ${s.title}\n\n_${s.why}_\n\n` +
    s.questions.map((q, i) => [
      `**${i + 1}. ${q.q}** (${q.difficulty ?? "Medium"})`,
      q.key_points?.length ? `Key points: ${q.key_points.join("; ")}` : "",
      q.a,
      q.code ? "```" + (q.code_lang || "") + "\n" + q.code + "\n```" : "",
      q.follow_ups?.length ? `Follow-ups:\n${q.follow_ups.map((f) => `- ${f}`).join("\n")}` : "",
      q.mistakes ? `Avoid: ${q.mistakes}` : "",
      q.tip ? `> Tip: ${q.tip}` : "",
      q.source_url ? `Source: ${q.source_url}` : "",
    ].filter(Boolean).join("\n\n")).join("\n\n"),
  ).join("\n\n");
  const c = plan.company;
  const company = c
    ? `## About ${goal.company}'s interviews\n\n${c.summary}\n\n${c.rounds.map((r, i) => `${i + 1}. ${r}`).join("\n")}\n\n${c.sources.length ? `Sources:\n${c.sources.map((s) => `- [${s.title}](${s.url})`).join("\n")}\n\n` : ""}`
    : "";
  return `# ${title(goal)} (${goal.timeline})\n\n${plan.headline}\n\n${company}## Day plan\n\n${days}\n\n## Tell me about yourself\n\n${plan.intro}\n\n${qs}\n`;
}

export function toText(plan: StudyPlan, goal: Goal) {
  const line = "=".repeat(60);
  const days = plan.plan.map((d) => `${d.day}: ${d.focus}\n${d.tasks.map((t) => `  - ${t}`).join("\n")}`).join("\n\n");
  const qs = plan.sections.map((s) =>
    `${s.title.toUpperCase()}\n${"-".repeat(s.title.length)}\n` +
    s.questions.map((q, i) => [
      `${i + 1}. ${q.q} [${q.difficulty ?? "Medium"}]`,
      q.key_points?.length ? `   Key points: ${q.key_points.join("; ")}` : "",
      `   Answer: ${q.a}`,
      q.code ? `   Code (${q.code_lang || "code"}):\n${q.code.split("\n").map((l) => "      " + l).join("\n")}` : "",
      q.follow_ups?.length ? `   Follow-ups: ${q.follow_ups.join(" | ")}` : "",
      q.mistakes ? `   Avoid: ${q.mistakes}` : "",
      q.source_url ? `   Source: ${q.source_url}` : "",
    ].filter(Boolean).join("\n")).join("\n\n"),
  ).join("\n\n");
  return `${title(goal).toUpperCase()}\nInterview in ${goal.timeline}\n${line}\n\n${plan.headline}\n\nDAY PLAN\n${line}\n${days}\n\nTELL ME ABOUT YOURSELF\n${line}\n${plan.intro}\n\nQUESTIONS\n${line}\n${qs}\n`;
}

/** Self-contained, print-ready HTML used for both PDF and Word. */
export function toHtml(plan: StudyPlan, goal: Goal) {
  const days = plan.plan.map((d) => `<h3>${esc(d.day)}: ${esc(d.focus)}</h3><ul>${d.tasks.map((t) => `<li>${esc(t)}</li>`).join("")}</ul>`).join("");
  const c = plan.company;
  const company = c ? `<h2>About ${esc(goal.company)}'s interviews</h2><p>${esc(c.summary)}</p><ol>${c.rounds.map((r) => `<li>${esc(r)}</li>`).join("")}</ol>` +
    (c.sources.length ? `<p><b>Sources</b></p><ul>${c.sources.map((s) => `<li>${esc(s.title)}: ${esc(s.url)}</li>`).join("")}</ul>` : "") : "";
  const qs = plan.sections.map((s) => `<h2>${esc(s.title)}</h2><p class="why">${esc(s.why)}</p>` + s.questions.map((q, i) => `
    <div class="q">
      <p class="qq">${i + 1}. ${esc(q.q)} <span class="d">${esc(q.difficulty ?? "Medium")}</span></p>
      ${q.key_points?.length ? `<p class="lbl">Key points</p><ul>${q.key_points.map((k) => `<li>${esc(k)}</li>`).join("")}</ul>` : ""}
      <p class="lbl">Model answer</p><p>${esc(q.a)}</p>
      ${q.code ? `<pre>${esc(q.code)}</pre>` : ""}
      ${q.follow_ups?.length ? `<p class="lbl">Follow-ups</p><ul>${q.follow_ups.map((f) => `<li>${esc(f)}</li>`).join("")}</ul>` : ""}
      ${q.mistakes ? `<p><b>Avoid:</b> ${esc(q.mistakes)}</p>` : ""}
      ${q.source_url ? `<p class="src">Source: ${esc(q.source_url)}</p>` : ""}
    </div>`).join("")).join("");
  return `<!DOCTYPE html><html><head><meta charset="utf-8"><title>${esc(title(goal))}</title>
<style>
body{font-family:Calibri,Arial,sans-serif;color:#111;line-height:1.5;max-width:780px;margin:24px auto;padding:0 16px;font-size:11pt}
h1{font-size:22pt;margin:0 0 4px}h2{font-size:15pt;margin:22px 0 6px;border-bottom:2px solid #2046f5;padding-bottom:3px}
h3{font-size:12pt;margin:12px 0 4px}.sub{color:#555}.why{color:#555;font-style:italic;margin-top:0}
.q{margin:12px 0;padding:8px 0;border-top:1px solid #ddd;page-break-inside:avoid}.qq{font-weight:bold;font-size:12pt}
.d{font-weight:normal;font-size:9pt;color:#555;border:1px solid #bbb;border-radius:4px;padding:0 5px}
.lbl{font-weight:bold;color:#2046f5;font-size:9.5pt;text-transform:uppercase;margin:8px 0 2px}
pre{background:#f3f5f9;border:1px solid #dde2ea;padding:8px 10px;font-family:Consolas,monospace;font-size:9.5pt;white-space:pre-wrap}
.src{font-size:9pt;color:#555}.intro{background:#f3f5f9;padding:10px 12px;border-radius:6px}
@page{margin:16mm}
</style></head><body>
<h1>${esc(title(goal))}</h1><p class="sub">Interview in ${esc(goal.timeline)}</p>
<p>${esc(plan.headline)}</p>${company}
<h2>Day plan</h2>${days}
<h2>Tell me about yourself</h2><p class="intro">${esc(plan.intro)}</p>
${qs}
</body></html>`;
}

function saveBlob(content: string, type: string, name: string) {
  const url = URL.createObjectURL(new Blob([content], { type }));
  Object.assign(document.createElement("a"), { href: url, download: name }).click();
  setTimeout(() => URL.revokeObjectURL(url), 1000);
}

export function exportPlan(format: Format, plan: StudyPlan, goal: Goal) {
  const base = fileBase(goal);
  if (format === "markdown") return saveBlob(toMarkdown(plan, goal), "text/markdown", `${base}.md`);
  if (format === "text") return saveBlob(toText(plan, goal), "text/plain", `${base}.txt`);
  // Word opens HTML saved with a .doc extension and keeps headings, lists and code formatting.
  if (format === "word") return saveBlob("﻿" + toHtml(plan, goal), "application/msword", `${base}.doc`);
  // PDF: print a hidden copy of the document; the browser's dialog has "Save as PDF".
  const frame = document.createElement("iframe");
  frame.style.cssText = "position:fixed;right:0;bottom:0;width:0;height:0;border:0";
  document.body.appendChild(frame);
  const doc = frame.contentDocument!;
  doc.open(); doc.write(toHtml(plan, goal)); doc.close();
  setTimeout(() => {
    frame.contentWindow!.focus();
    frame.contentWindow!.print();
    setTimeout(() => frame.remove(), 1000);
  }, 300);
}
