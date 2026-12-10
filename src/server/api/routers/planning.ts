import { TRPCError } from "@trpc/server";
import { and, asc, eq, gte, inArray, lt } from "drizzle-orm";
import { z } from "zod";
import { addDays, distributeEvenly, localDate, weekStart, weeksBetween } from "@/lib/domain";
import { env } from "@/server/env";
import { goals, studyBlocks, weeklyPlans } from "@/server/db/schema";
import { protectedProcedure, router } from "../trpc";
import { assertOwnGoal } from "./goals";

const day = z.string().regex(/^\d{4}-\d{2}-\d{2}$/);

export const planningRouter = router({
  /** R02 Grobplanung: Wochenraster (heute bis maximal sechs Monate) mit Soll-Minuten je Ziel. */
  weekly: protectedProcedure.query(async ({ ctx }) => {
    const today = localDate(new Date(), env.timeZone);
    const myGoals = await ctx.db
      .select()
      .from(goals)
      .where(and(eq(goals.userId, ctx.userId), eq(goals.archived, false)))
      .orderBy(asc(goals.deadline));
    const lastDeadline = myGoals.reduce((m, g) => (g.deadline > m ? g.deadline : m), addDays(today, 27));
    const weeks = weeksBetween(today, lastDeadline);
    const plans = myGoals.length
      ? await ctx.db
          .select()
          .from(weeklyPlans)
          .where(and(eq(weeklyPlans.userId, ctx.userId), gte(weeklyPlans.weekStart, weeks[0]!)))
      : [];
    return { weeks, goals: myGoals, plans };
  }),

  setWeekly: protectedProcedure
    .input(z.object({ goalId: z.string().uuid(), weekStart: day, plannedMinutes: z.number().int().min(0).max(60 * 80) }))
    .mutation(async ({ ctx, input }) => {
      await assertOwnGoal(ctx.userId, input.goalId);
      const ws = weekStart(input.weekStart);
      if (input.plannedMinutes === 0) {
        await ctx.db.delete(weeklyPlans).where(and(eq(weeklyPlans.goalId, input.goalId), eq(weeklyPlans.weekStart, ws)));
        return;
      }
      await ctx.db
        .insert(weeklyPlans)
        .values({ userId: ctx.userId, goalId: input.goalId, weekStart: ws, plannedMinutes: input.plannedMinutes })
        .onConflictDoUpdate({ target: [weeklyPlans.goalId, weeklyPlans.weekStart], set: { plannedMinutes: input.plannedMinutes } });
    }),

  /** Soll-Stunden eines Ziels gleichmäßig auf die Wochen bis zur Frist verteilen. */
  distribute: protectedProcedure.input(z.object({ goalId: z.string().uuid() })).mutation(async ({ ctx, input }) => {
    const g = await assertOwnGoal(ctx.userId, input.goalId);
    const today = localDate(new Date(), env.timeZone);
    const rows = distributeEvenly(g.targetHours, today, g.deadline);
    await ctx.db.delete(weeklyPlans).where(and(eq(weeklyPlans.goalId, g.id), gte(weeklyPlans.weekStart, weekStart(today))));
    if (rows.length) await ctx.db.insert(weeklyPlans).values(rows.map((r) => ({ ...r, goalId: g.id, userId: ctx.userId })));
  }),

  /** R03 Detailplanung: Lernblöcke und Zwischenziele eines Monats. */
  blocks: protectedProcedure.input(z.object({ month: z.string().regex(/^\d{4}-\d{2}$/) })).query(async ({ ctx, input }) => {
    const from = new Date(`${input.month}-01T00:00:00Z`);
    const to = new Date(from);
    to.setUTCMonth(to.getUTCMonth() + 1);
    from.setUTCDate(from.getUTCDate() - 1);
    to.setUTCDate(to.getUTCDate() + 1);
    return ctx.db
      .select()
      .from(studyBlocks)
      .where(and(eq(studyBlocks.userId, ctx.userId), gte(studyBlocks.startsAt, from), lt(studyBlocks.startsAt, to)))
      .orderBy(asc(studyBlocks.startsAt));
  }),

  createBlock: protectedProcedure
    .input(
      z.object({
        goalId: z.string().uuid(),
        title: z.string().trim().min(1, "Bitte einen Titel angeben.").max(120),
        startsAt: z.date(),
        durationMinutes: z.number().int().min(5).max(600),
        isMilestone: z.boolean().default(false),
      }),
    )
    .mutation(async ({ ctx, input }) => {
      await assertOwnGoal(ctx.userId, input.goalId);
      const max = new Date();
      max.setMonth(max.getMonth() + 1);
      max.setDate(max.getDate() + 7);
      if (input.startsAt > max) {
        throw new TRPCError({ code: "BAD_REQUEST", message: "Die Detailplanung umfasst nur den nächsten Monat." });
      }
      const [b] = await ctx.db.insert(studyBlocks).values({ ...input, userId: ctx.userId }).returning();
      return b;
    }),

  toggleBlock: protectedProcedure.input(z.object({ id: z.string().uuid(), done: z.boolean() })).mutation(async ({ ctx, input }) => {
    await ctx.db
      .update(studyBlocks)
      .set({ done: input.done })
      .where(and(eq(studyBlocks.id, input.id), eq(studyBlocks.userId, ctx.userId)));
  }),

  deleteBlock: protectedProcedure.input(z.object({ ids: z.array(z.string().uuid()).min(1) })).mutation(async ({ ctx, input }) => {
    await ctx.db.delete(studyBlocks).where(and(inArray(studyBlocks.id, input.ids), eq(studyBlocks.userId, ctx.userId)));
  }),
});
