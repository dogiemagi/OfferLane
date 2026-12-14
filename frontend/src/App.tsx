import { useEffect, useRef, useState } from "react";
import { SESSION_EXPIRED, getMe, logout, patchPlan, savePlan } from "./api";
import Icon from "./Icon";
import type { Goal, Profile, SavedPlan, User } from "./types";
import AuthScreen from "./views/AuthScreen";
import Dashboard from "./views/Dashboard";
import PlanView from "./views/PlanView";
import ProfilePage from "./views/ProfilePage";
import Wizard from "./views/Wizard";
import Landing from "./views/Landing";
import StoriesPage from "./views/StoriesPage";
import { ReportPage } from "./views/Share";
import { AboutPage, HelpPage, PrivacyPage, SiteFooter, TermsPage } from "./views/InfoPages";
import { BRAND, Logo } from "./brand";
import { ThemeToggle } from "./theme";

type Info = "about" | "privacy" | "terms" | "help";
type Route = { name: "home" } | { name: "new" } | { name: "plan"; id: number } | { name: "profile" } | { name: "stories" } | { name: "report"; token: string } | { name: "login" } | { name: "signup" } | { name: Info };
const INFO: Info[] = ["about", "privacy", "terms", "help"];

function parse(hash: string): Route {
  const m = hash.match(/^#\/plan\/(\d+)$/);
  if (m) return { name: "plan", id: Number(m[1]) };
  if (hash === "#/new") return { name: "new" };
  if (hash === "#/profile") return { name: "profile" };
  const rep = hash.match(/^#\/r\/([A-Za-z0-9_-]{16,})$/);
  if (rep) return { name: "report", token: rep[1] };
  if (hash === "#/stories") return { name: "stories" };
  if (hash === "#/login") return { name: "login" };
  if (hash === "#/signup") return { name: "signup" };
  const info = hash.replace(/^#\//, "").split("#")[0] as Info;
  if (INFO.includes(info)) return { name: info };
  return { name: "home" };
}
const go = (path: string) => { window.location.hash = path; };

function UserMenu({ user, onLogout }: { user: User; onLogout: () => void }) {
  const [open, setOpen] = useState(false);
  const ref = useRef<HTMLDivElement>(null);
  useEffect(() => {
    const close = (e: MouseEvent) => { if (!ref.current?.contains(e.target as Node)) setOpen(false); };
    document.addEventListener("click", close);
    return () => document.removeEventListener("click", close);
  }, []);
  const initials = user.name.split(" ").map((w) => w[0]).slice(0, 2).join("").toUpperCase();
  return (
    <div className="menu" ref={ref}>
      <button className="avatar-btn" onClick={() => setOpen(!open)} aria-expanded={open} aria-haspopup="menu">
        <span className="avatar">{initials}</span><span className="uname">{user.name}</span>
      </button>
      {open && (
        <div className="menu-pop card" role="menu">
          <div className="menu-who"><b>{user.name}</b><span className="muted">{user.email}</span></div>
          <button role="menuitem" onClick={() => { setOpen(false); go("/profile"); }}><Icon name="user" size={16} />Profile & settings</button>
          <button role="menuitem" onClick={() => { setOpen(false); onLogout(); }}><Icon name="arrowLeft" size={16} />Log out</button>
        </div>
      )}
    </div>
  );
}

export default function App() {
  const [user, setUser] = useState<User | null | undefined>(undefined); // undefined = checking
  const [route, setRoute] = useState<Route>(parse(window.location.hash));
  const [restart, setRestart] = useState<{ profile: Profile; goal: Goal } | undefined>();

  useEffect(() => { getMe().then(setUser).catch(() => setUser(null)); }, []);

  // One-time move of a plan saved in this browser by the earlier version into the signed-in account.
  const [migrated, setMigrated] = useState(false);
  const [ver, setVer] = useState(0);
  useEffect(() => {
    if (!user || migrated) return;
    setMigrated(true);
    try {
      const plan = localStorage.getItem("prepcoach:plan"), profile = localStorage.getItem("prepcoach:profile"), goal = localStorage.getItem("prepcoach:goal");
      if (!plan || !profile || !goal) return;
      const done = JSON.parse(localStorage.getItem("prepcoach:done") || "{}");
      savePlan(JSON.parse(profile), JSON.parse(goal), JSON.parse(plan))
        .then((saved) => patchPlan(saved.id, { done }))
        .then(() => {
          ["plan", "profile", "goal", "done", "step", "resumeReview"].forEach((k) => localStorage.removeItem("prepcoach:" + k));
          setVer((v) => v + 1); // reload the dashboard with the imported plan
        })
        .catch(() => undefined);
    } catch { /* storage unavailable or bad data: skip */ }
  }, [user, migrated]);
  useEffect(() => {
    const onHash = () => { setRoute(parse(window.location.hash)); window.scrollTo(0, 0); };
    const onExpired = () => setUser(null);
    window.addEventListener("hashchange", onHash);
    window.addEventListener(SESSION_EXPIRED, onExpired);
    return () => { window.removeEventListener("hashchange", onHash); window.removeEventListener(SESSION_EXPIRED, onExpired); };
  }, []);

  const doLogout = async () => { await logout().catch(() => undefined); setUser(null); go("/"); };

  if (user === undefined) return <div className="boot"><div className="spin" /></div>;
  // The shared report is public: it renders the same way whether or not someone is logged in.
  if (route.name === "report") return <><main className="main"><ReportPage token={route.token} /></main><SiteFooter /></>;
  const infoPage = (r: Route) =>
    r.name === "about" ? <AboutPage /> : r.name === "privacy" ? <PrivacyPage /> : r.name === "terms" ? <TermsPage /> : r.name === "help" ? <HelpPage /> : null;
  const scrollTo = (id: string) => { go("/"); setTimeout(() => document.getElementById(id)?.scrollIntoView({ behavior: "smooth" }), 60); };

  if (user === null) {
    const isAuth = route.name === "login" || route.name === "signup";
    if (isAuth) return <AuthScreen key={route.name} initialMode={route.name} onAuthed={(u) => { setUser(u); go("/"); }} />;
    const page = infoPage(route);
    return (
      <>
        <header className="topbar public">
          <div className="topbar-in">
            <button className="linkish" onClick={() => go("/")} aria-label={`${BRAND.name} home`}><Logo light /></button>
            <nav className="topnav">
              <button onClick={() => scrollTo("features")}>Features</button>
              <button onClick={() => scrollTo("how")}>How it works</button>
              <button className={route.name === "help" ? "on" : ""} onClick={() => go("/help")}>Help</button>
            </nav>
            <div className="pub-cta">
              <ThemeToggle compact />
              <button className="btn ghost sm on-dark" onClick={() => go("/login")}>Log in</button>
              <button className="btn primary sm accent" onClick={() => go("/signup")}>Get started</button>
            </div>
          </div>
        </header>
        {page ? <main className="main">{page}</main> : <Landing onSignup={() => go("/signup")} onLogin={() => go("/login")} />}
        <SiteFooter />
      </>
    );
  }

  return (
    <>
      <header className="topbar">
        <div className="topbar-in">
          <button className="linkish" onClick={() => go("/")} aria-label={`${BRAND.name} dashboard`}><Logo light /></button>
          <nav className="topnav">
            <button className={route.name === "home" ? "on" : ""} onClick={() => go("/")}>Dashboard</button>
            <button className={route.name === "new" ? "on" : ""} onClick={() => { setRestart(undefined); go("/new"); }}>New plan</button>
            <button className={route.name === "stories" ? "on" : ""} onClick={() => go("/stories")}>My stories</button>
          </nav>
          <div className="bar-right"><ThemeToggle compact /><UserMenu user={user} onLogout={doLogout} /></div>
        </div>
      </header>

      <main className="main">
        {route.name === "home" && <Dashboard key={ver} user={user} onNew={() => { setRestart(undefined); go("/new"); }} onOpen={(id) => go(`/plan/${id}`)} />}
        {route.name === "new" && (
          <Wizard key={restart ? "restart" : "fresh"} start={restart} onCancel={() => go("/")} onCreated={(id) => { setRestart(undefined); go(`/plan/${id}`); }} />
        )}
        {route.name === "plan" && (
          <PlanView id={route.id} onBack={() => go("/")}
            onEdit={(p: SavedPlan) => { setRestart({ profile: p.profile, goal: p.goal }); go("/new"); }} />
        )}
        {infoPage(route)}
        {route.name === "stories" && <StoriesPage />}
        {(route.name === "login" || route.name === "signup") && <Dashboard key={ver} user={user} onNew={() => go("/new")} onOpen={(id) => go(`/plan/${id}`)} />}
        {route.name === "profile" && (
          <ProfilePage user={user} onUser={setUser} onLogout={doLogout} onDeleted={() => { setUser(null); go("/"); }} />
        )}
      </main>

      <SiteFooter />
    </>
  );
}
