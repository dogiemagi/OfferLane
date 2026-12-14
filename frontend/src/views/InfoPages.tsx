import { useState } from "react";
import Icon from "../Icon";
import { BRAND, Logo } from "../brand";

const go = (p: string) => { window.location.hash = p; };

export function SiteFooter() {
  return (
    <footer className="site-foot">
      <div className="sf-in">
        <div className="sf-brand">
          <Logo size={30} light />
          <p>{BRAND.pitch}</p>
        </div>
        <div className="sf-col">
          <b>Product</b>
          <button onClick={() => go("/")}>Home</button>
          <button onClick={() => go("/help")}>Help & FAQ</button>
        </div>
        <div className="sf-col">
          <b>Company</b>
          <button onClick={() => go("/about")}>About us</button>
          <button onClick={() => go("/help#contact")}>Contact</button>
        </div>
        <div className="sf-col">
          <b>Legal</b>
          <button onClick={() => go("/privacy")}>Privacy policy</button>
          <button onClick={() => go("/terms")}>Terms of use</button>
        </div>
      </div>
      <div className="sf-bottom">
        <span>© {BRAND.year} {BRAND.company}. All rights reserved.</span>
        <span>AI-generated answers can be wrong. Review them before your interview.</span>
      </div>
    </footer>
  );
}

function Page({ title, sub, children }: { title: string; sub?: string; children: React.ReactNode }) {
  return (
    <div className="narrow doc">
      <div className="crumbs"><button className="btn ghost sm" onClick={() => go("/")}><Icon name="arrowLeft" size={15} />Home</button></div>
      <h1>{title}</h1>
      {sub && <p className="doc-sub">{sub}</p>}
      <div className="card doc-body">{children}</div>
    </div>
  );
}

export function AboutPage() {
  return (
    <Page title={`About ${BRAND.name}`} sub={BRAND.tagline}>
      <h2>Why we exist</h2>
      <p>Freshers spend hours jumping between blogs, forums and video playlists, never sure which questions matter for their role or company. {BRAND.name} brings it together: a plan built from your own resume, real questions candidates were asked, and practice that tells you exactly what to improve.</p>
      <h2>What we believe</h2>
      <ul>
        <li><b>Preparation should be personal.</b> Your projects and skills decide your questions, not a generic list.</li>
        <li><b>Sources matter.</b> When we show a question someone was asked, we show where it was reported.</li>
        <li><b>Honesty over hype.</b> AI helps you practise; it never invents achievements for your resume or answers.</li>
      </ul>
      <h2>Contact</h2>
      <p>Questions or feedback: <a href={`mailto:${BRAND.supportEmail}`}>{BRAND.supportEmail}</a></p>
    </Page>
  );
}

export function PrivacyPage() {
  return (
    <Page title="Privacy policy" sub={`Last updated ${new Date().toLocaleDateString(undefined, { day: "numeric", month: "long", year: "numeric" })}`}>
      <p className="note-box"><Icon name="alert" size={16} />This policy describes how the app works today. Have it reviewed by a legal professional before a public launch.</p>
      <h2>What we collect</h2>
      <ul>
        <li><b>Account details:</b> your name, email address and a securely hashed password. We never store your password in readable form.</li>
        <li><b>Resume content:</b> the details read from your resume (skills, education, experience, projects) and any edits you make.</li>
        <li><b>Your preparation data:</b> plans, questions, progress, practice answers, mock interview results and resume reviews.</li>
        <li><b>Activity dates:</b> the days you used the app, to show your streak.</li>
      </ul>
      <h2>How we use it</h2>
      <p>Only to provide the service: building your plan, generating questions and feedback, and showing your progress. We don't sell your data or use it for advertising.</p>
      <h2>Third-party services</h2>
      <ul>
        <li><b>AI provider (Google Gemini):</b> your resume file and the text needed to generate plans, questions and feedback are sent to the AI provider to process your request.</li>
        <li><b>Web search (Tavily):</b> when you collect interview questions, the company and role you enter are sent as search queries. Your resume is not sent.</li>
      </ul>
      <h2>Cookies</h2>
      <p>We use one essential cookie to keep you logged in. No tracking or advertising cookies.</p>
      <h2>Your choices</h2>
      <p>You can edit your details, delete any plan, or delete your account at any time from Profile & settings. Deleting your account permanently removes your plans, progress and history.</p>
      <h2>Contact</h2>
      <p>Privacy questions: <a href={`mailto:${BRAND.supportEmail}`}>{BRAND.supportEmail}</a></p>
    </Page>
  );
}

export function TermsPage() {
  return (
    <Page title="Terms of use" sub={`Last updated ${new Date().toLocaleDateString(undefined, { day: "numeric", month: "long", year: "numeric" })}`}>
      <p className="note-box"><Icon name="alert" size={16} />Template terms. Have them reviewed by a legal professional before a public launch.</p>
      <h2>Using {BRAND.name}</h2>
      <p>{BRAND.name} helps you prepare for job interviews. You must provide accurate account information and keep your password private. You're responsible for activity on your account.</p>
      <h2>AI-generated content</h2>
      <p>Plans, model answers, scores and reviews are generated by AI and may be incomplete or wrong. Use them as practice material and verify important facts. We don't guarantee interview outcomes or job offers.</p>
      <h2>Third-party content</h2>
      <p>Reported interview questions summarise public pages on other websites, linked as sources. Those sites own their content; check them for the full context.</p>
      <h2>Acceptable use</h2>
      <ul>
        <li>Don't upload content you don't have the right to share.</li>
        <li>Don't misuse the service, attempt to break it, or overload it with automated requests.</li>
        <li>Don't use generated material to misrepresent your skills or experience to an employer.</li>
      </ul>
      <h2>Your content</h2>
      <p>You keep ownership of your resume and answers. You let us process them only to provide the service.</p>
      <h2>Changes and termination</h2>
      <p>We may update these terms and will show the new date above. You can stop using the service and delete your account at any time.</p>
    </Page>
  );
}

const FAQ = [
  ["Is it free?", `Yes. Creating an account and building plans is free.`],
  ["Which resume formats work?", "PDF (including scanned PDFs) and plain text files up to 5 MB. You can also paste your resume text."],
  ["Where do the reported interview questions come from?", "We search sites where candidates share interview experiences, such as GeeksforGeeks, Glassdoor, AmbitionBox, LeetCode Discuss and Reddit, and link every question to the page it came from."],
  ["How long does a plan take?", "Usually 1–3 minutes. Adding a company adds web research, so it can take a little longer."],
  ["Can I practise by speaking?", "Yes. In Mock interview and Answer practice, use the Speak button (Chrome, Edge and Safari). Listen reads questions aloud."],
  ["Can I download my plan?", "Yes: PDF, Word, Markdown or plain text, from the plan's sidebar."],
  ["How do I delete my data?", "Delete a single plan from your dashboard, or your whole account from Profile & settings."],
  ["Why does it sometimes say the AI is busy?", "The AI provider occasionally has short spikes in demand. We retry automatically on several models; if it still fails, try again in a minute."],
];

export function HelpPage() {
  const [open, setOpen] = useState<number | null>(0);
  return (
    <Page title="Help & FAQ" sub="Answers to common questions.">
      <div className="faq">
        {FAQ.map(([q, a], i) => (
          <div key={q} className={"faq-item" + (open === i ? " open" : "")}>
            <button onClick={() => setOpen(open === i ? null : i)} aria-expanded={open === i}>{q}<Icon name="plus" size={16} /></button>
            {open === i && <p>{a}</p>}
          </div>
        ))}
      </div>
      <h2 id="contact">Contact support</h2>
      <p>Email <a href={`mailto:${BRAND.supportEmail}`}>{BRAND.supportEmail}</a>. Include the email you signed up with and what you were trying to do.</p>
    </Page>
  );
}
