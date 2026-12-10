import { TRPCError } from "@trpc/server";
import { and, desc, eq, inArray, isNull, ne } from "drizzle-orm";
import { z } from "zod";
import { netMinutes } from "@/lib/domain";
import { goals, sessionPauses, studySessions } from "@/server/db/schema";
import { db } from "@/server/db";
import { protectedProcedure, router } from "../trpc";
import { assertOwnGoal } from "./goals";

/** Die laufende oder pausierte Sitzung der Person (höchstens eine). */
async function activeSession(userId: string) {
  const [s] = await db
    .select()
    .from(studySessions)
    .where(and(eq(studySessions.userId, userId), ne(studySessions.status, "beendet")))
    .limit(1);
  if (!s) return null;
  const pauses = await db.select().from(sessionPauses).where(eq(sessionPauses.sessionId, s.id));
  return { ...s, pauses };
}

async function requireActive(userId: string) {
  const s = await activeSession(userId);
  if (!s) throw new TRPCError({ code: "NOT_FOUND", message: "Es läuft keine Stoppuhr." });
  return s;
}

export const sessionsRouter = router({
  /**
   * Die Stoppuhr speichert nur Zeitpunkte (Start, Pausen) auf dem Server.
   * Die Anzeige rechnet die Laufzeit daraus, deshalb überstehen Messungen Reload und Browser-Absturz.
   */
  active: protectedProcedure.query(async ({ ctx }) => {
    const s = await activeSession(ctx.userId);
    if (!s) return null;
    const [g] = await ctx.db.select({ title: goals.title, color: goals.color }).from(goals).where(eq(goals.id, s.goalId));
    return { ...s, goalTitle: g?.title ?? "", goalColor: g?.color ?? "#4f46e5", serverNow: new Date() };
  }),

  start: protectedProcedure.input(z.object({ goalId: z.string().uuid() })).mutation(async ({ ctx, input }) => {
    await assertOwnGoal(ctx.userId, input.goalId);
    if (await activeSession(ctx.userId)) {
      throw new TRPCError({ code: "CONFLICT", message: "Es läuft bereits eine Stoppuhr." });
    }
    const [s] = await ctx.db.insert(studySessions).values({ userId: ctx.userId, goalId: input.goalId, startedAt: new Date() }).returning();
    // Ein Ziel, an dem gelernt wird, ist mindestens „in Arbeit“.
    await ctx.db.update(goals).set({ status: "in_arbeit" }).where(and(eq(goals.id, input.goalId), eq(goals.status, "offen")));
    return s;
  }),

  pause: protectedProcedure.mutation(async ({ ctx }) => {
    const s = await requireActive(ctx.userId);
    if (s.status === "pausiert") return;
    await ctx.db.insert(sessionPauses).values({ sessionId: s.id, startedAt: new Date() });
    await ctx.db.update(studySessions).set({ status: "pausiert" }).where(eq(studySessions.id, s.id));
  }),

  resume: protectedProcedure.mutation(async ({ ctx }) => {
    const s = await requireActive(ctx.userId);
    if (s.status !== "pausiert") return;
    await ctx.db
      .update(sessionPauses)
      .set({ endedAt: new Date() })
      .where(and(eq(sessionPauses.sessionId, s.id), isNull(sessionPauses.endedAt)));
    await ctx.db.update(studySessions).set({ status: "laeuft" }).where(eq(studySessions.id, s.id));
  }),

  stop: protectedProcedure.input(z.object({ note: z.string().max(500).default("") })).mutation(async ({ ctx, input }) => {
    const s = await requireActive(ctx.userId);
    const now = new Date();
    await ctx.db.update(sessionPauses).set({ endedAt: now }).where(and(eq(sessionPauses.sessionId, s.id), isNull(sessionPauses.endedAt)));
    const pauses = s.pauses.map((p) => ({ startedAt: p.startedAt, endedAt: p.endedAt ?? now }));
    const minutes = netMinutes(s.startedAt, now, pauses, now);
    await ctx.db
      .update(studySessions)
      .set({ status: "beendet", endedAt: now, netMinutes: minutes, note: input.note })
      .where(eq(studySessions.id, s.id));
    return { netMinutes: minutes };
  }),

  discard: protectedProcedure.mutation(async ({ ctx }) => {
    const s = await requireActive(ctx.userId);
    await ctx.db.delete(studySessions).where(eq(studySessions.id, s.id));
  }),

  history: protectedProcedure
    .input(z.object({ goalId: z.string().uuid().optional() }).optional())
    .query(async ({ ctx, input }) => {
      return ctx.db
        .select({ session: studySessions, goalTitle: goals.title, goalColor: goals.color })
        .from(studySessions)
        .innerJoin(goals, eq(goals.id, studySessions.goalId))
        .where(
          and(
            eq(studySessions.userId, ctx.userId),
            eq(studySessions.status, "beendet"),
            input?.goalId ? eq(studySessions.goalId, input.goalId) : undefined,
          ),
        )
        .orderBy(desc(studySessions.startedAt))
        .limit(200);
    }),

  /** R09: Lernzeit nachtragen. */
  addManual: protectedProcedure
    .input(
      z.object({
        goalId: z.string().uuid(),
        startedAt: z.date(),
        netMinutes: z.number().int().min(1, "Mindestens 1 Minute.").max(720),
        note: z.string().max(500).default(""),
      }),
    )
    .mutation(async ({ ctx, input }) => {
      await assertOwnGoal(ctx.userId, input.goalId);
      if (input.startedAt > new Date()) throw new TRPCError({ code: "BAD_REQUEST", message: "Lernzeit kann nicht in der Zukunft liegen." });
      const endedAt = new Date(input.startedAt.getTime() + input.netMinutes * 60000);
      await ctx.db.insert(studySessions).values({ ...input, userId: ctx.userId, endedAt, status: "beendet", corrected: true });
    }),

  /** R09: Lernsitzung korrigieren. */
  correct: protectedProcedure
    .input(
      z.object({
        id: z.string().uuid(),
        goalId: z.string().uuid(),
        netMinutes: z.number().int().min(1).max(720),
        note: z.string().max(500),
      }),
    )
    .mutation(async ({ ctx, input }) => {
      await assertOwnGoal(ctx.userId, input.goalId);
      const { id, ...data } = input;
      await ctx.db
        .update(studySessions)
        .set({ ...data, corrected: true })
        .where(and(eq(studySessions.id, id), eq(studySessions.userId, ctx.userId), eq(studySessions.status, "beendet")));
    }),

  delete: protectedProcedure.input(z.object({ ids: z.array(z.string().uuid()).min(1) })).mutation(async ({ ctx, input }) => {
    await ctx.db.delete(studySessions).where(and(inArray(studySessions.id, input.ids), eq(studySessions.userId, ctx.userId)));
  }),
});
