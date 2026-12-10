import { and, asc, eq, gte } from "drizzle-orm";
import { addDays, catchUpPerWeek, computeStreak, dinoMood, goalProgress, isoWeek, localDate, sollIst, weekStart } from "@/lib/domain";
import { env } from "@/server/env";
import { goals, studyBlocks, studySessions, weeklyPlans } from "@/server/db/schema";
import { protectedProcedure, router } from "../trpc";

const PAST_WEEKS = 7;
const FUTURE_WEEKS = 4;

/** R06: Veranschaulichung der Zielerreichung (Soll-Ist je Woche, Fortschritt je Ziel, erreichte Ziele). */
export const dashboardRouter = router({
  overview: protectedProcedure.query(async ({ ctx }) => {
    const tz = env.timeZone;
    const today = localDate(new Date(), tz);
    const thisWeek = weekStart(today);
    const firstWeek = addDays(thisWeek, -7 * PAST_WEEKS);

    const [myGoals, plans, sessions, blocksToday] = await Promise.all([
      ctx.db.select().from(goals).where(eq(goals.userId, ctx.userId)).orderBy(asc(goals.deadline)),
      ctx.db.select().from(weeklyPlans).where(eq(weeklyPlans.userId, ctx.userId)),
      ctx.db
        .select()
        .from(studySessions)
        .where(and(eq(studySessions.userId, ctx.userId), eq(studySessions.status, "beendet"))),
      ctx.db
        .select()
        .from(studyBlocks)
        .where(and(eq(studyBlocks.userId, ctx.userId), gte(studyBlocks.startsAt, new Date(Date.now() - 86400000))))
        .orderBy(asc(studyBlocks.startsAt)),
    ]);

    const sessionDay = (s: (typeof sessions)[number]) => localDate(s.startedAt, tz);
    const istByWeek = new Map<string, number>();
    const istByGoal = new Map<string, number>();
    let todayMinutes = 0;
    let lastSessionDay: string | null = null;
    const minutesByDay = new Map<string, number>();
    for (const s of sessions) {
      const d = sessionDay(s);
      const w = weekStart(d);
      istByWeek.set(w, (istByWeek.get(w) ?? 0) + s.netMinutes);
      istByGoal.set(s.goalId, (istByGoal.get(s.goalId) ?? 0) + s.netMinutes);
      minutesByDay.set(d, (minutesByDay.get(d) ?? 0) + s.netMinutes);
      if (d === today) todayMinutes += s.netMinutes;
      if (!lastSessionDay || d > lastSessionDay) lastSessionDay = d;
    }
    const sollByWeek = new Map<string, number>();
    const sollToDateByGoal = new Map<string, number>();
    for (const p of plans) {
      sollByWeek.set(p.weekStart, (sollByWeek.get(p.weekStart) ?? 0) + p.plannedMinutes);
      if (p.weekStart <= thisWeek) sollToDateByGoal.set(p.goalId, (sollToDateByGoal.get(p.goalId) ?? 0) + p.plannedMinutes);
    }

    const weeks = Array.from({ length: PAST_WEEKS + 1 + FUTURE_WEEKS }, (_, i) => addDays(firstWeek, 7 * i)).map((w) => ({
      weekStart: w,
      label: `KW ${isoWeek(w)}`,
      current: w === thisWeek,
      sollMinutes: sollByWeek.get(w) ?? 0,
      istMinutes: w <= thisWeek ? (istByWeek.get(w) ?? 0) : null,
    }));

    const active = myGoals.filter((g) => !g.archived);
    const goalStats = active.map((g) => {
      const ist = istByGoal.get(g.id) ?? 0;
      const sollToDate = sollToDateByGoal.get(g.id) ?? 0;
      return {
        id: g.id,
        title: g.title,
        type: g.type,
        color: g.color,
        status: g.status,
        deadline: g.deadline,
        targetHours: g.targetHours,
        istMinutes: ist,
        progress: goalProgress(ist, g.targetHours),
        sollToDate: sollIst(sollToDate, ist),
        catchUpPerWeek: g.status === "erreicht" ? 0 : catchUpPerWeek(g.targetHours, ist, today, g.deadline),
        daysLeft: Math.round((Date.parse(g.deadline) - Date.parse(today)) / 86400000),
      };
    });

    const week = sollIst(sollByWeek.get(thisWeek) ?? 0, istByWeek.get(thisWeek) ?? 0);
    const achieved = myGoals
      .filter((g) => g.status === "erreicht")
      .sort((a, b) => (b.achievedAt ?? "").localeCompare(a.achievedAt ?? ""))
      .map((g) => ({ id: g.id, title: g.title, type: g.type, achievedAt: g.achievedAt, color: g.color }));

    const streak = computeStreak(minutesByDay, today);

    return {
      today,
      streak,
      mood: dinoMood(streak),
      todayMinutes,
      week,
      weeks,
      goals: goalStats,
      achieved,
      openGoals: active.filter((g) => g.status !== "erreicht").length,
      lastSessionDay,
      blocksToday: blocksToday.filter((b) => localDate(b.startsAt, tz) === today),
    };
  }),
});
