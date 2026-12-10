import { and, desc, eq, gte, lt, ne } from "drizzle-orm";
import nodemailer from "nodemailer";
import { addDays, inactivityDays, localDate } from "@/lib/domain";
import { db } from "./db";
import { goals, studyBlocks, studySessions, users } from "./db/schema";
import { env } from "./env";

export type ReminderItem =
  | { kind: "block"; id: string; title: string; startsAt: Date; minutesUntil: number; isMilestone: boolean }
  | { kind: "inactivity"; days: number };

/** Hinweise für eine Person zu einem Zeitpunkt (In-App, R07 und R08). */
export async function pendingReminders(userId: string, now = new Date()): Promise<ReminderItem[]> {
  const [user] = await db.select().from(users).where(eq(users.id, userId)).limit(1);
  if (!user) return [];
  const items: ReminderItem[] = [];

  const soon = await db
    .select()
    .from(studyBlocks)
    .where(
      and(
        eq(studyBlocks.userId, userId),
        eq(studyBlocks.done, false),
        gte(studyBlocks.startsAt, new Date(now.getTime() - 10 * 60000)),
        lt(studyBlocks.startsAt, new Date(now.getTime() + 30 * 60000)),
      ),
    );
  for (const b of soon) {
    items.push({
      kind: "block",
      id: b.id,
      title: b.title,
      startsAt: b.startsAt,
      isMilestone: b.isMilestone,
      minutesUntil: Math.round((b.startsAt.getTime() - now.getTime()) / 60000),
    });
  }

  const today = localDate(now, env.timeZone);
  const [last] = await db
    .select({ startedAt: studySessions.startedAt })
    .from(studySessions)
    .where(eq(studySessions.userId, userId))
    .orderBy(desc(studySessions.startedAt))
    .limit(1);
  const openGoals = await db
    .select({ id: goals.id })
    .from(goals)
    .where(and(eq(goals.userId, userId), eq(goals.archived, false), ne(goals.status, "erreicht")))
    .limit(1);
  // Ohne bisherige Sitzung zählt der Tag der Registrierung als letzter Aktivitätstag.
  const lastDay = last ? localDate(last.startedAt, env.timeZone) : localDate(user.createdAt, env.timeZone);
  const inactive = inactivityDays(lastDay, today, openGoals.length > 0, user.inactivityDays);
  if (inactive !== null) items.push({ kind: "inactivity", days: inactive });
  return items;
}

function transporter() {
  if (!process.env.SMTP_HOST) return null;
  return nodemailer.createTransport({
    host: process.env.SMTP_HOST,
    port: Number(process.env.SMTP_PORT || 587),
    auth: process.env.SMTP_USER ? { user: process.env.SMTP_USER, pass: process.env.SMTP_PASS } : undefined,
  });
}

const fmtTime = (d: Date) => new Intl.DateTimeFormat("de-DE", { timeZone: env.timeZone, hour: "2-digit", minute: "2-digit" }).format(d);

/**
 * Täglicher Cron Job: E-Mail mit den Lernblöcken des Tages und ggf. Inaktivitätshinweis.
 * Im kostenlosen Vercel-Plan laufen Cron Jobs höchstens einmal täglich, deshalb eine Tageszusammenfassung.
 * Ohne SMTP-Konfiguration werden die Erinnerungen nur protokolliert.
 */
export async function sendDailyDigests(now = new Date()) {
  const mail = transporter();
  const today = localDate(now, env.timeZone);
  const all = await db.select().from(users).where(eq(users.reminderEmail, true));
  const result: { email: string; blocks: number; inactivity: number | null; sent: boolean }[] = [];

  for (const u of all) {
    const dayStart = new Date(`${today}T00:00:00Z`);
    const blocks = (
      await db
        .select()
        .from(studyBlocks)
        .where(
          and(
            eq(studyBlocks.userId, u.id),
            eq(studyBlocks.done, false),
            gte(studyBlocks.startsAt, new Date(dayStart.getTime() - 86400000)),
            lt(studyBlocks.startsAt, new Date(`${addDays(today, 1)}T23:59:59Z`)),
          ),
        )
    ).filter((b) => localDate(b.startsAt, env.timeZone) === today);
    const inactivity = (await pendingReminders(u.id, now)).find((r) => r.kind === "inactivity");
    const inactiveDays = inactivity && inactivity.kind === "inactivity" ? inactivity.days : null;
    if (!blocks.length && inactiveDays === null) continue;

    const lines = [
      `Hallo ${u.name},`,
      "",
      blocks.length ? "heute hast du folgende Lerneinheiten geplant:" : "",
      ...blocks.map((b) => `• ${fmtTime(b.startsAt)} Uhr – ${b.title} (${b.durationMinutes} min)${b.isMilestone ? " [Zwischenziel]" : ""}`),
      inactiveDays !== null ? `\nDu hast seit ${inactiveDays} Tagen keine Lernzeit erfasst. Schon ein kurzer Block hilft, dranzubleiben.` : "",
      "",
      "Dein Lernzeit-Manager",
    ].filter((l, i, a) => l !== "" || a[i - 1] !== "");

    let sent = false;
    if (mail) {
      await mail.sendMail({ from: process.env.SMTP_FROM, to: u.email, subject: "Deine Lernplanung für heute", text: lines.join("\n") });
      sent = true;
    } else {
      console.info(`[Erinnerung] an ${u.email}:\n${lines.join("\n")}`);
    }
    for (const b of blocks) await db.update(studyBlocks).set({ remindedAt: now }).where(eq(studyBlocks.id, b.id));
    result.push({ email: u.email, blocks: blocks.length, inactivity: inactiveDays, sent });
  }
  return result;
}
