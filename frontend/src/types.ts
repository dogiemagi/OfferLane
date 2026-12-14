export type Level = "Fresher" | "Intern experience" | "0-2 years" | "2+ years";
export const LEVELS: Level[] = ["Fresher", "Intern experience", "0-2 years", "2+ years"];

export interface Profile {
  name: string;
  level: Level;
  education: string;
  skills: string[];
  experience: string;
  projects: string;
}
export interface ExtractedProfile extends Profile {
  suggested_role: string;
}

export type Timeline = "3 days" | "1 week" | "2 weeks" | "1 month";
export const TIMELINES: Timeline[] = ["3 days", "1 week", "2 weeks", "1 month"];

export interface Goal {
  role: string;
  timeline: Timeline;
  focus: string[];
  company: string;
  company_details: string;
  job_description?: string;
}

export interface Source { title: string; url: string }
export interface Question {
  q: string;
  difficulty: "Easy" | "Medium" | "Hard";
  key_points: string[];
  a: string;
  code?: string;
  code_lang?: string;
  follow_ups: string[];
  mistakes: string;
  tip: string;
  source_url: string;
}
export interface ReportedQuestion { q: string; round: string; a: string; code?: string; code_lang?: string; source_url: string }
export interface Experiences {
  company: string; role: string; summary: string; rounds: string[]; questions: ReportedQuestion[]; tips: string[]; sources: Source[]; collected_at: string;
}
export interface StoryFields { title: string; situation: string; task: string; action: string; result: string; tags: string[] }
export interface Story extends StoryFields { id: number; created_at: string; updated_at: string }
export interface StoryDraft extends StoryFields { gaps: string[] }
export const STORY_TAGS = ["Teamwork", "Leadership", "Conflict", "Challenge", "Failure", "Deadline", "Initiative", "Learning", "Problem solving", "Communication"];
export interface PublicReport {
  name: string; role: string; company: string; timeline: string; day: number; total_days: number;
  ready: number; total: number; sections: { title: string; ready: number; total: number }[];
  mocks: { id: number; overall: number; questions: number; created_at: string }[]; stories: number; updated_at: string;
}
export interface User { id: number; email: string; name: string; created_at: string }
export interface PlanSummary {
  id: number; role: string; company: string; timeline: string; total: number; ready: number; created_at: string; updated_at: string;
}
export interface SavedPlan {
  id: number; profile: Profile; goal: Goal; plan: StudyPlan; done: Record<string, boolean>;
  review: ResumeReview | null; created_at: string; updated_at: string;
}
export interface Stats {
  plans: number; questions: number; ready: number; best_mock: number | null; streak: number; active_days: string[];
  mocks: { id: number; plan_id: number | null; overall: number; questions: number; created_at: string }[];
}
export interface QuizItem { question: string; options: string[]; answer_index: number; explanation: string }
export interface MockAnswer { question: string; answer: string; seconds: number }
export interface MockReport {
  overall: number; verdict: string; strengths: string[]; weak_areas: string[]; next_steps: string[];
  items: { score: number; comment: string }[];
}
export interface ResumeReview {
  ats_score: number; summary: string; strengths: string[]; issues: string[];
  missing_keywords: string[]; rewrites: { before: string; after: string }[];
}
export interface Feedback { score: number; verdict: string; strengths: string[]; improve: string[]; better_answer: string }

export interface StudyPlan {
  headline: string;
  plan: { day: string; focus: string; tasks: string[] }[];
  sections: { title: string; why: string; questions: Question[] }[];
  intro: string;
  company: { summary: string; rounds: string[]; sources: Source[] } | null;
  experiences?: Experiences | null;
  srs?: Record<string, { box: number; due: string }>;
}

export const EMPTY_GOAL: Goal = { role: "", timeline: "2 weeks", focus: [], company: "", company_details: "", job_description: "" };

export const ROLES = [
  "Software Engineer", "Full Stack Developer", "Frontend Developer", "Backend Developer",
  "AI / ML Engineer", "Data Analyst", "Data Scientist", "QA / Test Engineer", "DevOps / Cloud Engineer",
];
export const FOCUS = [
  "Role technical", "Technical HR / managerial", "General HR", "My projects",
  "Coding and DSA", "Core CS (OOP, DBMS, OS, CN)", "AI / ML / LLMs", "System design basics", "Aptitude and reasoning",
];
export const DEFAULT_FOCUS = ["Role technical", "Technical HR / managerial", "General HR", "My projects"];

/** Only render links that are plain https URLs. */
export const safeUrl = (u: string) => (/^https:\/\//i.test(u) ? u : "");
