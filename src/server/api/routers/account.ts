import { TRPCError } from "@trpc/server";
import bcrypt from "bcryptjs";
import { eq } from "drizzle-orm";
import { z } from "zod";
import { isAllowedEmail } from "@/lib/domain";
import { env } from "@/server/env";
import { goals, sessionPauses, studyBlocks, studySessions, users, weeklyPlans } from "@/server/db/schema";
import { pendingReminders } from "@/server/reminders";
import { protectedProcedure, publicProcedure, router } from "../trpc";

export const accountRouter = router({
  register: publicProcedure
    .input(
      z.object({
        name: z.string().trim().min(2, "Bitte deinen Namen angeben.").max(80),
        email: z.string().trim().toLowerCase().email("Bitte eine gültige E-Mail-Adresse angeben."),
        password: z.string().min(8, "Das Passwort braucht mindestens 8 Zeichen.").max(100),
      }),
    )
    .mutation(async ({ ctx, input }) => {
      if (!isAllowedEmail(input.email, env.allowedDomains)) {
        throw new TRPCError({
          code: "FORBIDDEN",
          message: `Registrierung nur mit einer Hochschuladresse (${env.allowedDomains.join(", ")}).`,
        });
      }
      const [exists] = await ctx.db.select({ id: users.id }).from(users).where(eq(users.email, input.email)).limit(1);
      if (exists) throw new TRPCError({ code: "CONFLICT", message: "Zu dieser E-Mail-Adresse gibt es schon ein Konto." });
      const passwordHash = await bcrypt.hash(input.password, 10);
      await ctx.db.insert(users).values({ name: input.name, email: input.email, passwordHash });
      return { ok: true };
    }),

  me: protectedProcedure.query(async ({ ctx }) => {
    const [u] = await ctx.db
      .select({ name: users.name, email: users.email, reminderEmail: users.reminderEmail, inactivityDays: users.inactivityDays })
      .from(users)
      .where(eq(users.id, ctx.userId));
    if (!u) throw new TRPCError({ code: "UNAUTHORIZED" });
    return u;
  }),

  updateSettings: protectedProcedure
    .input(z.object({ name: z.string().trim().min(2).max(80), reminderEmail: z.boolean(), inactivityDays: z.number().int().min(1).max(30) }))
    .mutation(async ({ ctx, input }) => {
      await ctx.db.update(users).set(input).where(eq(users.id, ctx.userId));
    }),

  reminders: protectedProcedure.query(({ ctx }) => pendingReminders(ctx.userId)),

  /** Datenschutz: Export aller eigenen Daten als JSON. */
  exportData: protectedProcedure.query(async ({ ctx }) => {
    const [user] = await ctx.db
      .select({ name: users.name, email: users.email, createdAt: users.createdAt })
      .from(users)
      .where(eq(users.id, ctx.userId));
    const sessions = await ctx.db.select().from(studySessions).where(eq(studySessions.userId, ctx.userId));
    const pauses = sessions.length
      ? (await ctx.db.select().from(sessionPauses)).filter((p) => sessions.some((s) => s.id === p.sessionId))
      : [];
    return {
      exportedAt: new Date(),
      user,
      goals: await ctx.db.select().from(goals).where(eq(goals.userId, ctx.userId)),
      weeklyPlans: await ctx.db.select().from(weeklyPlans).where(eq(weeklyPlans.userId, ctx.userId)),
      studyBlocks: await ctx.db.select().from(studyBlocks).where(eq(studyBlocks.userId, ctx.userId)),
      studySessions: sessions,
      sessionPauses: pauses,
    };
  }),

  /** Datenschutz: Konto und alle Daten löschen (Kaskade in der Datenbank). */
  deleteAccount: protectedProcedure.input(z.object({ password: z.string().min(1) })).mutation(async ({ ctx, input }) => {
    const [u] = await ctx.db.select().from(users).where(eq(users.id, ctx.userId));
    if (!u || !(await bcrypt.compare(input.password, u.passwordHash))) {
      throw new TRPCError({ code: "FORBIDDEN", message: "Das Passwort ist falsch." });
    }
    await ctx.db.delete(users).where(eq(users.id, ctx.userId));
  }),
});
