import { TRPCError } from "@trpc/server";
import { and, asc, eq, sql } from "drizzle-orm";
import { z } from "zod";
import { localDate, validateDeadline } from "@/lib/domain";
import { env } from "@/server/env";
import { goals, studySessions } from "@/server/db/schema";
import { protectedProcedure, router } from "../trpc";
import { db } from "@/server/db";

export const goalInput = z.object({
  title: z.string().trim().min(1, "Bitte einen Titel angeben.").max(120),
  type: z.enum(["modul", "klausur", "projektbericht", "sonstiges"]),
  deadline: z.string().regex(/^\d{4}-\d{2}-\d{2}$/, "Bitte ein gültiges Datum angeben."),
  targetHours: z.number().int().min(1, "Soll-Stunden müssen mindestens 1 sein.").max(1000),
  color: z.string().regex(/^#[0-9a-fA-F]{6}$/).default("#4f46e5"),
});

/** Stellt sicher, dass das Ziel der angemeldeten Person gehört. */
export async function assertOwnGoal(userId: string, goalId: string) {
  const [g] = await db.select().from(goals).where(and(eq(goals.id, goalId), eq(goals.userId, userId))).limit(1);
  if (!g) throw new TRPCError({ code: "NOT_FOUND", message: "Lernziel nicht gefunden." });
  return g;
}

function checkDeadline(deadline: string) {
  const res = validateDeadline(deadline, localDate(new Date(), env.timeZone));
  if (!res.ok) throw new TRPCError({ code: "BAD_REQUEST", message: res.reason });
}

export const goalsRouter = router({
  list: protectedProcedure
    .input(z.object({ includeArchived: z.boolean().default(false) }).optional())
    .query(async ({ ctx, input }) => {
      const rows = await ctx.db
        .select()
        .from(goals)
        .where(and(eq(goals.userId, ctx.userId), input?.includeArchived ? undefined : eq(goals.archived, false)))
        .orderBy(asc(goals.deadline));
      const sums = await ctx.db
        .select({ goalId: studySessions.goalId, minutes: sql<number>`coalesce(sum(${studySessions.netMinutes}), 0)`.mapWith(Number) })
        .from(studySessions)
        .where(and(eq(studySessions.userId, ctx.userId), eq(studySessions.status, "beendet")))
        .groupBy(studySessions.goalId);
      const byGoal = new Map(sums.map((r) => [r.goalId, r.minutes]));
      return rows.map((g) => ({ ...g, istMinutes: byGoal.get(g.id) ?? 0 }));
    }),

  create: protectedProcedure.input(goalInput).mutation(async ({ ctx, input }) => {
    checkDeadline(input.deadline);
    const [g] = await ctx.db.insert(goals).values({ ...input, userId: ctx.userId }).returning();
    return g;
  }),

  update: protectedProcedure.input(goalInput.extend({ id: z.string().uuid() })).mutation(async ({ ctx, input }) => {
    const current = await assertOwnGoal(ctx.userId, input.id);
    if (current.deadline !== input.deadline) checkDeadline(input.deadline);
    const { id, ...data } = input;
    const [g] = await ctx.db.update(goals).set(data).where(eq(goals.id, id)).returning();
    return g;
  }),

  /** R05: Status setzen; „erreicht“ speichert das Datum. */
  setStatus: protectedProcedure
    .input(z.object({ id: z.string().uuid(), status: z.enum(["offen", "in_arbeit", "erreicht"]) }))
    .mutation(async ({ ctx, input }) => {
      await assertOwnGoal(ctx.userId, input.id);
      const achievedAt = input.status === "erreicht" ? localDate(new Date(), env.timeZone) : null;
      await ctx.db.update(goals).set({ status: input.status, achievedAt }).where(eq(goals.id, input.id));
    }),

  setArchived: protectedProcedure
    .input(z.object({ id: z.string().uuid(), archived: z.boolean() }))
    .mutation(async ({ ctx, input }) => {
      await assertOwnGoal(ctx.userId, input.id);
      await ctx.db.update(goals).set({ archived: input.archived }).where(eq(goals.id, input.id));
    }),

  delete: protectedProcedure.input(z.object({ id: z.string().uuid() })).mutation(async ({ ctx, input }) => {
    await assertOwnGoal(ctx.userId, input.id);
    await ctx.db.delete(goals).where(eq(goals.id, input.id));
  }),
});
