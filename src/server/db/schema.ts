import {
  boolean,
  date,
  integer,
  pgEnum,
  pgTable,
  text,
  timestamp,
  uniqueIndex,
  uuid,
} from "drizzle-orm/pg-core";

export const goalTypeEnum = pgEnum("goal_type", ["modul", "klausur", "projektbericht", "sonstiges"]);
export const goalStatusEnum = pgEnum("goal_status", ["offen", "in_arbeit", "erreicht"]);
export const sessionStatusEnum = pgEnum("session_status", ["laeuft", "pausiert", "beendet"]);

/** Benutzer:innen. passwordHash ist für Login mit E-Mail und Passwort (u. a. Test-Accounts). */
export const users = pgTable("users", {
  id: uuid("id").primaryKey().defaultRandom(),
  email: text("email").notNull().unique(),
  name: text("name").notNull(),
  passwordHash: text("password_hash").notNull(),
  reminderEmail: boolean("reminder_email").notNull().default(true),
  inactivityDays: integer("inactivity_days").notNull().default(3),
  createdAt: timestamp("created_at", { withTimezone: true }).notNull().defaultNow(),
});

/** Lernziele (R01, R05): Frist maximal sechs Monate in der Zukunft. */
export const goals = pgTable("goals", {
  id: uuid("id").primaryKey().defaultRandom(),
  userId: uuid("user_id")
    .notNull()
    .references(() => users.id, { onDelete: "cascade" }),
  title: text("title").notNull(),
  type: goalTypeEnum("type").notNull().default("modul"),
  deadline: date("deadline").notNull(),
  targetHours: integer("target_hours").notNull(),
  status: goalStatusEnum("status").notNull().default("offen"),
  achievedAt: date("achieved_at"),
  archived: boolean("archived").notNull().default(false),
  color: text("color").notNull().default("#4f46e5"),
  createdAt: timestamp("created_at", { withTimezone: true }).notNull().defaultNow(),
});

/** Grobplanung (R02): Soll-Minuten je Ziel und Kalenderwoche (Montag). */
export const weeklyPlans = pgTable(
  "weekly_plans",
  {
    id: uuid("id").primaryKey().defaultRandom(),
    userId: uuid("user_id")
      .notNull()
      .references(() => users.id, { onDelete: "cascade" }),
    goalId: uuid("goal_id")
      .notNull()
      .references(() => goals.id, { onDelete: "cascade" }),
    weekStart: date("week_start").notNull(),
    plannedMinutes: integer("planned_minutes").notNull(),
  },
  (t) => [uniqueIndex("weekly_plans_goal_week").on(t.goalId, t.weekStart)],
);

/** Detailplanung (R03): Lernblöcke und Zwischenziele innerhalb eines Monats. */
export const studyBlocks = pgTable("study_blocks", {
  id: uuid("id").primaryKey().defaultRandom(),
  userId: uuid("user_id")
    .notNull()
    .references(() => users.id, { onDelete: "cascade" }),
  goalId: uuid("goal_id")
    .notNull()
    .references(() => goals.id, { onDelete: "cascade" }),
  title: text("title").notNull(),
  startsAt: timestamp("starts_at", { withTimezone: true }).notNull(),
  durationMinutes: integer("duration_minutes").notNull(),
  isMilestone: boolean("is_milestone").notNull().default(false),
  done: boolean("done").notNull().default(false),
  remindedAt: timestamp("reminded_at", { withTimezone: true }),
});

/** Lernsitzungen mit der Stoppuhr (R04) oder nachgetragen (R09). */
export const studySessions = pgTable("study_sessions", {
  id: uuid("id").primaryKey().defaultRandom(),
  userId: uuid("user_id")
    .notNull()
    .references(() => users.id, { onDelete: "cascade" }),
  goalId: uuid("goal_id")
    .notNull()
    .references(() => goals.id, { onDelete: "cascade" }),
  startedAt: timestamp("started_at", { withTimezone: true }).notNull(),
  endedAt: timestamp("ended_at", { withTimezone: true }),
  status: sessionStatusEnum("status").notNull().default("laeuft"),
  netMinutes: integer("net_minutes").notNull().default(0),
  note: text("note").notNull().default(""),
  corrected: boolean("corrected").notNull().default(false),
});

/** Pausen einer Sitzung als Intervalle; gezählt wird nur die Netto-Zeit. */
export const sessionPauses = pgTable("session_pauses", {
  id: uuid("id").primaryKey().defaultRandom(),
  sessionId: uuid("session_id")
    .notNull()
    .references(() => studySessions.id, { onDelete: "cascade" }),
  startedAt: timestamp("started_at", { withTimezone: true }).notNull(),
  endedAt: timestamp("ended_at", { withTimezone: true }),
});

export type Goal = typeof goals.$inferSelect;
export type StudyBlock = typeof studyBlocks.$inferSelect;
export type StudySession = typeof studySessions.$inferSelect;

/** Karteikarten-Stapel, optional einem Lernziel zugeordnet. */
export const decks = pgTable("decks", {
  id: uuid("id").primaryKey().defaultRandom(),
  userId: uuid("user_id")
    .notNull()
    .references(() => users.id, { onDelete: "cascade" }),
  goalId: uuid("goal_id").references(() => goals.id, { onDelete: "set null" }),
  title: text("title").notNull(),
  createdAt: timestamp("created_at", { withTimezone: true }).notNull().defaultNow(),
});

/** Karteikarten im Leitner-System: Fach 1–5, fällig ab `dueDate`. */
export const flashcards = pgTable("flashcards", {
  id: uuid("id").primaryKey().defaultRandom(),
  deckId: uuid("deck_id")
    .notNull()
    .references(() => decks.id, { onDelete: "cascade" }),
  userId: uuid("user_id")
    .notNull()
    .references(() => users.id, { onDelete: "cascade" }),
  front: text("front").notNull(),
  back: text("back").notNull(),
  box: integer("box").notNull().default(1),
  dueDate: date("due_date").notNull(),
  reviewCount: integer("review_count").notNull().default(0),
  correctCount: integer("correct_count").notNull().default(0),
  lastReviewedAt: timestamp("last_reviewed_at", { withTimezone: true }),
  createdAt: timestamp("created_at", { withTimezone: true }).notNull().defaultNow(),
});

export type Deck = typeof decks.$inferSelect;
export type Flashcard = typeof flashcards.$inferSelect;
