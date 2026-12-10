/**
 * Fachlogik ohne Abhängigkeiten zu Datenbank oder Oberfläche.
 * Alle Funktionen sind rein und werden mit Vitest getestet (tests/domain.test.ts).
 */

export const MAX_GOAL_MONTHS = 6;
export const HOURS_PER_ECTS = 30;

export type Interval = { startedAt: Date; endedAt: Date | null };

/** Netto-Lernzeit in Millisekunden: Gesamtdauer abzüglich aller Pausen (offene Pausen bis `now`). */
export function netDurationMs(start: Date, end: Date | null, pauses: Interval[], now: Date = new Date()): number {
  const stop = end ?? now;
  const gross = Math.max(0, stop.getTime() - start.getTime());
  const paused = pauses.reduce((sum, p) => {
    const ps = Math.max(p.startedAt.getTime(), start.getTime());
    const pe = Math.min((p.endedAt ?? stop).getTime(), stop.getTime());
    return sum + Math.max(0, pe - ps);
  }, 0);
  return Math.max(0, gross - paused);
}

export function netMinutes(start: Date, end: Date | null, pauses: Interval[], now: Date = new Date()): number {
  return Math.round(netDurationMs(start, end, pauses, now) / 60000);
}

/** Datum als YYYY-MM-DD in der gewünschten Zeitzone. */
export function localDate(d: Date, timeZone = "Europe/Berlin"): string {
  return new Intl.DateTimeFormat("en-CA", { timeZone, year: "numeric", month: "2-digit", day: "2-digit" }).format(d);
}

/** Rechnen mit Datums-Strings (YYYY-MM-DD) ohne Zeitzonenfehler. */
export function addDays(day: string, n: number): string {
  const d = new Date(`${day}T00:00:00Z`);
  d.setUTCDate(d.getUTCDate() + n);
  return d.toISOString().slice(0, 10);
}

/** Montag der Woche, in der `day` liegt. */
export function weekStart(day: string): string {
  const d = new Date(`${day}T00:00:00Z`);
  const offset = (d.getUTCDay() + 6) % 7;
  return addDays(day, -offset);
}

/** Alle Wochenanfänge (Montage) von `from` bis einschließlich der Woche von `to`. */
export function weeksBetween(from: string, to: string): string[] {
  const out: string[] = [];
  for (let w = weekStart(from); w <= weekStart(to); w = addDays(w, 7)) out.push(w);
  return out;
}

/** ISO-Kalenderwoche. */
export function isoWeek(day: string): number {
  const d = new Date(`${day}T00:00:00Z`);
  d.setUTCDate(d.getUTCDate() + 4 - (d.getUTCDay() || 7));
  const yearStart = new Date(Date.UTC(d.getUTCFullYear(), 0, 1));
  return Math.ceil(((d.getTime() - yearStart.getTime()) / 86400000 + 1) / 7);
}

/** Frist eines Lernziels: heute oder später und höchstens sechs Monate entfernt. */
export function validateDeadline(deadline: string, today: string): { ok: true } | { ok: false; reason: string } {
  if (deadline < today) return { ok: false, reason: "Die Frist liegt in der Vergangenheit." };
  const max = new Date(`${today}T00:00:00Z`);
  max.setUTCMonth(max.getUTCMonth() + MAX_GOAL_MONTHS);
  if (deadline > max.toISOString().slice(0, 10)) {
    return { ok: false, reason: `Die Frist darf höchstens ${MAX_GOAL_MONTHS} Monate in der Zukunft liegen.` };
  }
  return { ok: true };
}

/** Vorschlag für Soll-Stunden aus ECTS (R10). */
export function suggestedHours(ects: number): number {
  return Math.max(0, Math.round(ects * HOURS_PER_ECTS));
}

/** Gleichmäßige Verteilung der Soll-Stunden auf die Wochen bis zur Frist (Grobplanung). */
export function distributeEvenly(targetHours: number, from: string, deadline: string): { weekStart: string; plannedMinutes: number }[] {
  const weeks = weeksBetween(from, deadline);
  if (weeks.length === 0) return [];
  const total = targetHours * 60;
  const base = Math.floor(total / weeks.length / 15) * 15;
  let rest = total - base * weeks.length;
  return weeks.map((w) => {
    const extra = rest >= 15 ? 15 : 0;
    rest -= extra;
    return { weekStart: w, plannedMinutes: base + extra };
  });
}

export type SollIst = { soll: number; ist: number; quote: number; diff: number };

/** Soll-Ist-Vergleich in Minuten; Quote in Prozent (0, wenn kein Soll). */
export function sollIst(sollMinutes: number, istMinutes: number): SollIst {
  return {
    soll: sollMinutes,
    ist: istMinutes,
    diff: istMinutes - sollMinutes,
    quote: sollMinutes > 0 ? Math.round((istMinutes / sollMinutes) * 100) : 0,
  };
}

/** Fortschritt eines Ziels in Prozent (gedeckelt auf 100). */
export function goalProgress(istMinutes: number, targetHours: number): number {
  if (targetHours <= 0) return 0;
  return Math.min(100, Math.round((istMinutes / (targetHours * 60)) * 100));
}

/** Lernblöcke, die innerhalb der nächsten `windowMinutes` beginnen und noch nicht erinnert wurden (R07). */
export function dueBlockReminders<T extends { startsAt: Date; done: boolean; remindedAt: Date | null }>(
  blocks: T[],
  now: Date,
  windowMinutes = 30,
): T[] {
  const until = now.getTime() + windowMinutes * 60000;
  return blocks.filter((b) => !b.done && !b.remindedAt && b.startsAt.getTime() >= now.getTime() && b.startsAt.getTime() <= until);
}

/**
 * Ungeplante Inaktivität (R08): Es gibt offene Lernziele, aber seit `days` Tagen keine Lernsitzung.
 * Gibt die Anzahl der inaktiven Tage zurück oder null, wenn keine Erinnerung nötig ist.
 */
export function inactivityDays(lastSessionDay: string | null, today: string, hasOpenGoals: boolean, days: number): number | null {
  if (!hasOpenGoals || days <= 0) return null;
  if (!lastSessionDay) return days;
  const diff = Math.round((Date.parse(`${today}T00:00:00Z`) - Date.parse(`${lastSessionDay}T00:00:00Z`)) / 86400000);
  return diff >= days ? diff : null;
}

/** Vorschlag bei Rückstand (R11): fehlende Minuten gleichmäßig auf die verbleibenden Wochen verteilen. */
export function catchUpPerWeek(targetHours: number, istMinutes: number, today: string, deadline: string): number {
  const missing = targetHours * 60 - istMinutes;
  if (missing <= 0) return 0;
  const weeks = Math.max(1, weeksBetween(today, deadline).length);
  return Math.ceil(missing / weeks / 15) * 15;
}

export function formatMinutes(min: number): string {
  const m = Math.round(min);
  const h = Math.floor(Math.abs(m) / 60);
  const r = Math.abs(m) % 60;
  const sign = m < 0 ? "−" : "";
  return h ? `${sign}${h} h ${String(r).padStart(2, "0")} min` : `${sign}${r} min`;
}

export function formatClock(ms: number): string {
  const s = Math.max(0, Math.floor(ms / 1000));
  const h = Math.floor(s / 3600);
  const mm = String(Math.floor(s / 60) % 60).padStart(2, "0");
  const ss = String(s % 60).padStart(2, "0");
  return h ? `${h}:${mm}:${ss}` : `${mm}:${ss}`;
}

export function isAllowedEmail(email: string, allowedDomains: string[]): boolean {
  const domain = email.trim().toLowerCase().split("@")[1];
  if (!domain) return false;
  if (allowedDomains.length === 0) return true;
  return allowedDomains.some((d) => domain === d || domain.endsWith(`.${d}`));
}

/** Mindestlernzeit pro Tag, damit ein Tag für die Lernserie zählt. */
export const STREAK_MIN_MINUTES = 15;

export type Streak = {
  current: number;
  longest: number;
  learnedToday: boolean;
  todayMinutes: number;
  /** Die letzten 7 Tage (ältester zuerst) mit Minuten und ob der Tag zählt. */
  last7: { day: string; minutes: number; counts: boolean }[];
};

/**
 * Lernserie: aufeinanderfolgende Tage mit mindestens `minMinutes` Lernzeit.
 * Heute darf noch offen sein – die Serie reißt erst, wenn gestern nicht gelernt wurde.
 */
export function computeStreak(minutesByDay: Map<string, number>, today: string, minMinutes = STREAK_MIN_MINUTES): Streak {
  const counts = (d: string) => (minutesByDay.get(d) ?? 0) >= minMinutes;
  const learnedToday = counts(today);
  let current = 0;
  let d = learnedToday ? today : addDays(today, -1);
  while (counts(d)) {
    current++;
    d = addDays(d, -1);
  }
  let longest = 0;
  let run = 0;
  let prev: string | null = null;
  for (const day of [...minutesByDay.keys()].filter(counts).sort()) {
    run = prev && addDays(prev, 1) === day ? run + 1 : 1;
    longest = Math.max(longest, run);
    prev = day;
  }
  const last7 = Array.from({ length: 7 }, (_, i) => {
    const day = addDays(today, i - 6);
    return { day, minutes: minutesByDay.get(day) ?? 0, counts: counts(day) };
  });
  return { current, longest: Math.max(longest, current), learnedToday, todayMinutes: minutesByDay.get(today) ?? 0, last7 };
}

export type DinoMood = "stolz" | "froh" | "wartet" | "traurig" | "neu";

/** Stimmung des Lern-Dinos abhängig von der Lernserie. */
export function dinoMood(s: Pick<Streak, "current" | "learnedToday" | "longest">): DinoMood {
  if (s.learnedToday && s.current > 0 && s.current % 7 === 0) return "stolz";
  if (s.learnedToday) return "froh";
  if (s.current > 0) return "wartet";
  if (s.longest > 0) return "traurig";
  return "neu";
}

/** Leitner-System: Wiederholungsabstand in Tagen je Fach (1–5). */
export const LEITNER_INTERVALS = [1, 2, 4, 8, 16] as const;
export const LEITNER_BOXES = LEITNER_INTERVALS.length;

/**
 * Nächstes Fach und Fälligkeit nach einer Abfrage.
 * Gewusst: ein Fach weiter (höchstens Fach 5), fällig nach dem Abstand des neuen Fachs.
 * Nicht gewusst: zurück in Fach 1, heute noch einmal fällig.
 */
export function leitnerNext(box: number, correct: boolean, today: string): { box: number; dueDate: string } {
  if (!correct) return { box: 1, dueDate: today };
  const next = Math.min(LEITNER_BOXES, Math.max(1, box) + 1);
  return { box: next, dueDate: addDays(today, LEITNER_INTERVALS[next - 1]!) };
}
