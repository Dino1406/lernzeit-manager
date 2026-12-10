import { initTRPC, TRPCError } from "@trpc/server";
import superjson from "superjson";
import { ZodError } from "zod";
import { auth } from "@/server/auth";
import { db } from "@/server/db";

export async function createContext() {
  const session = await auth();
  return { db, userId: session?.user?.id ?? null };
}

const t = initTRPC.context<typeof createContext>().create({
  transformer: superjson,
  errorFormatter({ shape, error }) {
    return {
      ...shape,
      message: error.cause instanceof ZodError ? (error.cause.issues[0]?.message ?? shape.message) : shape.message,
    };
  },
});

export const router = t.router;
export const publicProcedure = t.procedure;

/** Nur für angemeldete Nutzer:innen; liefert userId garantiert als string. */
export const protectedProcedure = t.procedure.use(({ ctx, next }) => {
  if (!ctx.userId) throw new TRPCError({ code: "UNAUTHORIZED", message: "Bitte melde dich an." });
  return next({ ctx: { ...ctx, userId: ctx.userId } });
});
