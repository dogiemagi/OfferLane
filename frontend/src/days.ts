/* Which day of the prep plan is today, based on when the plan was created. */
const TOTAL: Record<string, number> = { "3 days": 3, "1 week": 7, "2 weeks": 14, "1 month": 30 };

export function planDay(createdAt: string, timeline: string) {
  const total = TOTAL[timeline] ?? 14;
  const start = new Date(createdAt);
  const startDay = new Date(start.getFullYear(), start.getMonth(), start.getDate()).getTime();
  const now = new Date();
  const today = new Date(now.getFullYear(), now.getMonth(), now.getDate()).getTime();
  const day = Math.floor((today - startDay) / 86400000) + 1;
  return { day: Math.max(1, day), total, over: day > total };
}

/** "Day 3" -> [3,3]; "Days 3-4" or "Days 3–4" -> [3,4]; anything else -> null. */
export function dayRange(label: string): [number, number] | null {
  const m = label.match(/(\d+)\s*(?:[-–—to]+\s*(\d+))?/i);
  if (!m) return null;
  const a = Number(m[1]), b = m[2] ? Number(m[2]) : a;
  return [Math.min(a, b), Math.max(a, b)];
}
