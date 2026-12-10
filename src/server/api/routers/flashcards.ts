import { TRPCError } from "@trpc/server";
import { and, asc, desc, eq, lte, sql } from "drizzle-orm";
import { z } from "zod";
import { leitnerNext, localDate } from "@/lib/domain";
import { db } from "@/server/db";
import { decks, flashcards, goals, studySessions } from "@/server/db/schema";
import { env } from "@/server/env";
import { protectedProcedure, router } from "../trpc";
import { assertOwnGoal } from "./goals";

const today = () => localDate(new Date(), env.timeZone);

async function assertOwnDeck(userId: string, deckId: string) {
  const [d] = await db.select().from(decks).where(and(eq(decks.id, deckId), eq(decks.userId, userId))).limit(1);
  if (!d) throw new TRPCError({ code: "NOT_FOUND", message: "Stapel nicht gefunden." });
  return d;
}

const cardInput = z.object({
  front: z.string().trim().min(1, "Bitte eine Frage eingeben.").max(1000),
  back: z.string().trim().min(1, "Bitte eine Antwort eingeben.").max(2000),
});

/** Karteikarten-Manager mit Leitner-System (5 Fächer). */
export const flashcardsRouter = router({
  decks: protectedProcedure.query(async ({ ctx }) => {
    const t = today();
    const rows = await ctx.db
      .select({
        deck: decks,
        goalTitle: goals.title,
        goalColor: goals.color,
        total: sql<number>`count(${flashcards.id})`.mapWith(Number),
        due: sql<number>`count(${flashcards.id}) filter (where ${flashcards.dueDate} <= ${t})`.mapWith(Number),
        mastered: sql<number>`count(${flashcards.id}) filter (where ${flashcards.box} = 5)`.mapWith(Number),
      })
      .from(decks)
      .leftJoin(goals, eq(goals.id, decks.goalId))
      .leftJoin(flashcards, eq(flashcards.deckId, decks.id))
      .where(eq(decks.userId, ctx.userId))
      .groupBy(decks.id, goals.title, goals.color)
      .orderBy(desc(decks.createdAt));
    return rows;
  }),

  deck: protectedProcedure.input(z.object({ id: z.string().uuid() })).query(async ({ ctx, input }) => {
    const deck = await assertOwnDeck(ctx.userId, input.id);
    const cards = await ctx.db.select().from(flashcards).where(eq(flashcards.deckId, deck.id)).orderBy(asc(flashcards.createdAt));
    const goal = deck.goalId ? (await ctx.db.select().from(goals).where(eq(goals.id, deck.goalId)))[0] : undefined;
    return { deck, cards, goal: goal ?? null, today: today() };
  }),

  createDeck: protectedProcedure
    .input(z.object({ title: z.string().trim().min(1, "Bitte einen Titel angeben.").max(120), goalId: z.string().uuid().nullable() }))
    .mutation(async ({ ctx, input }) => {
      if (input.goalId) await assertOwnGoal(ctx.userId, input.goalId);
      const [d] = await ctx.db.insert(decks).values({ ...input, userId: ctx.userId }).returning();
      return d!;
    }),

  updateDeck: protectedProcedure
    .input(z.object({ id: z.string().uuid(), title: z.string().trim().min(1).max(120), goalId: z.string().uuid().nullable() }))
    .mutation(async ({ ctx, input }) => {
      await assertOwnDeck(ctx.userId, input.id);
      if (input.goalId) await assertOwnGoal(ctx.userId, input.goalId);
      await ctx.db.update(decks).set({ title: input.title, goalId: input.goalId }).where(eq(decks.id, input.id));
    }),

  deleteDeck: protectedProcedure.input(z.object({ id: z.string().uuid() })).mutation(async ({ ctx, input }) => {
    await assertOwnDeck(ctx.userId, input.id);
    await ctx.db.delete(decks).where(eq(decks.id, input.id));
  }),

  createCard: protectedProcedure.input(cardInput.extend({ deckId: z.string().uuid() })).mutation(async ({ ctx, input }) => {
    await assertOwnDeck(ctx.userId, input.deckId);
    await ctx.db.insert(flashcards).values({ ...input, userId: ctx.userId, dueDate: today() });
  }),

  updateCard: protectedProcedure.input(cardInput.extend({ id: z.string().uuid() })).mutation(async ({ ctx, input }) => {
    const { id, ...data } = input;
    await ctx.db.update(flashcards).set(data).where(and(eq(flashcards.id, id), eq(flashcards.userId, ctx.userId)));
  }),

  deleteCard: protectedProcedure.input(z.object({ id: z.string().uuid() })).mutation(async ({ ctx, input }) => {
    await ctx.db.delete(flashcards).where(and(eq(flashcards.id, input.id), eq(flashcards.userId, ctx.userId)));
  }),

  /** Fällige Karten eines Stapels; mit `all` alle Karten (freies Üben). */
  due: protectedProcedure.input(z.object({ deckId: z.string().uuid(), all: z.boolean().default(false) })).query(async ({ ctx, input }) => {
    const deck = await assertOwnDeck(ctx.userId, input.deckId);
    const cards = await ctx.db
      .select()
      .from(flashcards)
      .where(and(eq(flashcards.deckId, deck.id), input.all ? undefined : lte(flashcards.dueDate, today())))
      .orderBy(asc(flashcards.box), asc(flashcards.dueDate));
    return { deck, cards };
  }),

  review: protectedProcedure.input(z.object({ id: z.string().uuid(), correct: z.boolean() })).mutation(async ({ ctx, input }) => {
    const [card] = await ctx.db
      .select()
      .from(flashcards)
      .where(and(eq(flashcards.id, input.id), eq(flashcards.userId, ctx.userId)))
      .limit(1);
    if (!card) throw new TRPCError({ code: "NOT_FOUND", message: "Karte nicht gefunden." });
    const next = leitnerNext(card.box, input.correct, today());
    await ctx.db
      .update(flashcards)
      .set({
        ...next,
        reviewCount: card.reviewCount + 1,
        correctCount: card.correctCount + (input.correct ? 1 : 0),
        lastReviewedAt: new Date(),
      })
      .where(eq(flashcards.id, card.id));
    return next;
  }),

  /** Lernzeit einer Abfragerunde als Lernsitzung speichern (zählt für Fortschritt und Lernserie). */
  logRound: protectedProcedure
    .input(z.object({ deckId: z.string().uuid(), startedAt: z.date(), cards: z.number().int().min(1) }))
    .mutation(async ({ ctx, input }) => {
      const deck = await assertOwnDeck(ctx.userId, input.deckId);
      const minutes = Math.min(720, Math.round((Date.now() - input.startedAt.getTime()) / 60000));
      if (!deck.goalId || minutes < 1) return { savedMinutes: 0 };
      await ctx.db.insert(studySessions).values({
        userId: ctx.userId,
        goalId: deck.goalId,
        startedAt: input.startedAt,
        endedAt: new Date(),
        status: "beendet",
        netMinutes: minutes,
        note: `Karteikarten: ${deck.title} (${input.cards} Karten)`,
      });
      return { savedMinutes: minutes };
    }),
});
