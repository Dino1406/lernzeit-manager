import { router } from "./trpc";
import { accountRouter } from "./routers/account";
import { dashboardRouter } from "./routers/dashboard";
import { flashcardsRouter } from "./routers/flashcards";
import { goalsRouter } from "./routers/goals";
import { planningRouter } from "./routers/planning";
import { sessionsRouter } from "./routers/sessions";

export const appRouter = router({
  account: accountRouter,
  goals: goalsRouter,
  planning: planningRouter,
  sessions: sessionsRouter,
  dashboard: dashboardRouter,
  flashcards: flashcardsRouter,
});

export type AppRouter = typeof appRouter;
