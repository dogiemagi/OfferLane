import type {
  Experiences, ExtractedProfile, Feedback, Goal, MockAnswer, MockReport, PlanSummary, Profile, Question, QuizItem, ResumeReview,
  PublicReport, SavedPlan, Stats, Story, StoryDraft, StoryFields, StudyPlan, User,
} from "./types";

/** Fired when the server says the session is gone, so the app can show the login screen. */
export const SESSION_EXPIRED = "prep:session-expired";

async function call<T>(url: string, init: RequestInit = {}): Promise<T> {
  let res: Response;
  try {
    res = await fetch(url, { credentials: "same-origin", ...init });
  } catch {
    throw new Error("Can't reach the server. Is the backend running?");
  }
  const body = await res.json().catch(() => ({}));
  if (res.status === 401 && !url.startsWith("/api/auth/")) window.dispatchEvent(new Event(SESSION_EXPIRED));
  if (!res.ok) {
    const d = body.detail;
    throw new Error(typeof d === "string" ? d : Array.isArray(d) ? "Please check the form and try again." : "Something went wrong.");
  }
  return body as T;
}
const send = (method: string, body?: unknown): RequestInit => ({
  method,
  headers: { "Content-Type": "application/json" },
  body: body === undefined ? undefined : JSON.stringify(body),
});
const post = (body: unknown) => send("POST", body);

// ---- Accounts ----
export const getMe = () => call<User>("/api/me");
export const register = (name: string, email: string, password: string) => call<User>("/api/auth/register", post({ name, email, password }));
export const login = (email: string, password: string) => call<User>("/api/auth/login", post({ email, password }));
export const logout = () => call<{ ok: boolean }>("/api/auth/logout", post({}));
export const updateMe = (name: string) => call<User>("/api/me", send("PATCH", { name }));
export const changePassword = (current: string, next: string) => call<{ ok: boolean }>("/api/me/password", post({ current, new: next }));
export const deleteAccount = () => call<{ ok: boolean }>("/api/me", send("DELETE"));

// ---- Saved plans, mocks, stats ----
export const listPlans = () => call<PlanSummary[]>("/api/plans");
export const getPlan = (id: number) => call<SavedPlan>(`/api/plans/${id}`);
export const savePlan = (profile: Profile, goal: Goal, plan: StudyPlan) => call<SavedPlan>("/api/plans", post({ profile, goal, plan }));
export const patchPlan = (id: number, patch: Partial<Pick<SavedPlan, "profile" | "goal" | "plan" | "done" | "review">>) =>
  call<PlanSummary>(`/api/plans/${id}`, send("PATCH", patch));
export const deletePlan = (id: number) => call<{ ok: boolean }>(`/api/plans/${id}`, send("DELETE"));
export const saveMock = (plan_id: number | null, answers: MockAnswer[], report: MockReport) =>
  call<unknown>("/api/mocks", post({ plan_id, answers, report }));
export const getStats = () => call<Stats>("/api/stats");

// ---- Share progress ----
export const getShare = (id: number) => call<{ token: string | null }>(`/api/plans/${id}/share`);
export const createShare = (id: number) => call<{ token: string | null }>(`/api/plans/${id}/share`, post({}));
export const revokeShare = (id: number) => call<{ token: string | null }>(`/api/plans/${id}/share`, send("DELETE"));
export const getReport = (token: string) => call<PublicReport>(`/api/shared/${encodeURIComponent(token)}`);

// ---- STAR stories ----
export const listStories = () => call<Story[]>("/api/stories");
export const createStory = (s: StoryFields) => call<Story>("/api/stories", post(s));
export const updateStory = (id: number, s: StoryFields) => call<Story>(`/api/stories/${id}`, send("PUT", s));
export const deleteStory = (id: number) => call<{ ok: boolean }>(`/api/stories/${id}`, send("DELETE"));
export const draftStory = (notes: string, mode: "draft" | "polish" = "draft", profile?: Profile) =>
  call<StoryDraft>("/api/stories/draft", post({ notes, mode, profile }));

// ---- AI ----
export function uploadResume(file: File) {
  const fd = new FormData();
  fd.append("file", file);
  return call<ExtractedProfile>("/api/resume", { method: "POST", body: fd });
}
export const createPlan = (profile: Profile, goal: Goal) => call<StudyPlan>("/api/plan", post({ profile, goal }));
export const moreQuestions = (profile: Profile, goal: Goal, section: string, existing: string[]) =>
  call<{ questions: Question[] }>("/api/more", post({ profile, goal, section, existing })).then((r) => r.questions);
export const getFeedback = (role: string, question: string, model_answer: string, user_answer: string) =>
  call<Feedback>("/api/feedback", post({ role, question, model_answer, user_answer }));
export const makeQuiz = (role: string, topic: string, material: string[], count = 8) =>
  call<{ items: QuizItem[] }>("/api/quiz", post({ role, topic, material, count })).then((r) => r.items);
export const getMockReport = (role: string, company: string, answers: MockAnswer[]) =>
  call<MockReport>("/api/mock-report", post({ role, company, answers }));
export const collectExperiences = (company: string, role: string) => call<Experiences>("/api/experiences", post({ company, role }));
export const webSearchStatus = () => call<{ web_search: boolean }>("/api/experiences/status");
export type CoachReply = {
  reply: string; plan_changed: boolean;
  steps: { tool: string; label: string; detail: string }[];
  sources: { title: string; url: string }[];
};
export const coachChat = (planId: number, messages: { role: "user" | "assistant"; text: string }[]) =>
  call<CoachReply>(`/api/plans/${planId}/chat`, post({ messages }));
export const reviewResume = (profile: Profile, role: string, company: string) =>
  call<ResumeReview>("/api/resume-review", post({ profile, role, company }));
