/**
 * Legt die Test-Accounts für den Tutor an (MS 4) und füllt sie mit Beispieldaten.
 * Aufruf: npm run db:seed  (idempotent: vorhandene Test-Accounts werden neu aufgebaut)
 */
import "dotenv/config";
import bcrypt from "bcryptjs";
import { drizzle } from "drizzle-orm/postgres-js";
import { inArray } from "drizzle-orm";
import postgres from "postgres";
import { addDays, distributeEvenly, localDate } from "../../lib/domain";
import * as s from "./schema";

const TZ = process.env.APP_TIMEZONE || "Europe/Berlin";
const client = postgres(process.env.DATABASE_URL!, { max: 1, onnotice: () => {} });
const db = drizzle(client, { schema: s });

const TEST_ACCOUNTS = [
  { email: "tutor@test.lernzeit.de", name: "Tutor (Test)", password: "Tutor2026!", demo: true },
  { email: "student@test.lernzeit.de", name: "Studierende (Test)", password: "Student2026!", demo: true },
  { email: "leer@test.lernzeit.de", name: "Leeres Konto (Test)", password: "Leer2026!", demo: false },
];

const today = localDate(new Date(), TZ);
const at = (day: string, hm: string) => new Date(`${day}T${hm}:00${offset(day)}`);
function offset(day: string) {
  // Europa/Berlin: Winterzeit +01:00, Sommerzeit +02:00 (ausreichend genau für Beispieldaten)
  const m = Number(day.slice(5, 7));
  return m >= 4 && m <= 10 ? "+02:00" : "+01:00";
}
const inMonths = (n: number) => {
  const d = new Date(`${today}T00:00:00Z`);
  d.setUTCMonth(d.getUTCMonth() + n);
  return d.toISOString().slice(0, 10);
};

async function seedDemo(userId: string) {
  const goals = await db
    .insert(s.goals)
    .values([
      { userId, title: "Datenbanken (IDBS01) abschließen", type: "modul", deadline: inMonths(3), targetHours: 150, color: "#4f46e5", status: "in_arbeit" },
      { userId, title: "Klausur Mathematik Grundlagen", type: "klausur", deadline: addDays(today, 45), targetHours: 60, color: "#0ea5e9", status: "in_arbeit" },
      { userId, title: "Projektbericht ISEF01 einreichen", type: "projektbericht", deadline: addDays(today, 36), targetHours: 40, color: "#16a34a", status: "offen" },
      { userId, title: "Englisch B2 Modul", type: "modul", deadline: addDays(today, 20), targetHours: 25, color: "#f59e0b", status: "erreicht", achievedAt: addDays(today, -3) },
    ])
    .returning();
  const [dbGoal, mathe, bericht] = goals as [s.Goal, s.Goal, s.Goal, s.Goal];

  // Grobplanung: Soll-Stunden ab vor vier Wochen gleichmäßig verteilen
  const start = addDays(today, -28);
  for (const g of [dbGoal, mathe, bericht]) {
    const rows = distributeEvenly(g.targetHours, start, g.deadline);
    await db.insert(s.weeklyPlans).values(rows.map((r) => ({ ...r, goalId: g.id, userId })));
  }

  // Lernsitzungen der letzten 4 Wochen (realistisch unregelmäßig)
  const notes = ["Kapitel gelesen", "Übungsaufgaben", "Zusammenfassung", "Videovorlesung", "Altklausur", ""];
  const sessions: (typeof s.studySessions.$inferInsert)[] = [];
  for (let i = 28; i >= 1; i--) {
    if (i % 9 === 4) continue; // einzelne Tage ohne Lernzeit
    const day = addDays(today, -i);
    for (let j = 0; j < 2; j++) {
      const g = [dbGoal, mathe, bericht][(i + j) % 3]!;
      const minutes = 45 + ((i * 17 + j * 29) % 80);
      const startedAt = at(day, j ? "19:00" : "08:30");
      sessions.push({ userId, goalId: g.id, startedAt, endedAt: new Date(startedAt.getTime() + minutes * 60000), status: "beendet", netMinutes: minutes, note: notes[(i + j) % notes.length]! });
    }
  }
  await db.insert(s.studySessions).values(sessions);

  // Karteikarten: ein Stapel zu Datenbanken, Karten in verschiedenen Fächern
  const [deck] = await db.insert(s.decks).values({ userId, goalId: dbGoal.id, title: "Datenbanken – Grundbegriffe" }).returning();
  const cards: [string, string, number][] = [
    ["Was ist ein Primärschlüssel?", "Ein Attribut (oder eine Attributkombination), das jeden Datensatz einer Tabelle eindeutig identifiziert.", 3],
    ["Was ist ein Fremdschlüssel?", "Ein Attribut, das auf den Primärschlüssel einer anderen Tabelle verweist und so Beziehungen herstellt.", 2],
    ["Wann ist eine Relation in 1. Normalform?", "Wenn alle Attribute atomar sind, also keine Wiederholungsgruppen oder Listen enthalten.", 1],
    ["Was verlangt die 2. Normalform zusätzlich?", "1NF und jedes Nicht-Schlüsselattribut hängt voll funktional vom gesamten Primärschlüssel ab.", 1],
    ["Was verlangt die 3. Normalform zusätzlich?", "2NF und keine transitiven Abhängigkeiten von Nicht-Schlüsselattributen.", 1],
    ["Unterschied INNER JOIN und LEFT JOIN?", "INNER JOIN liefert nur passende Zeilen beider Tabellen, LEFT JOIN alle Zeilen der linken Tabelle, ergänzt um passende der rechten (sonst NULL).", 2],
    ["Wofür steht ACID?", "Atomicity, Consistency, Isolation, Durability – Eigenschaften zuverlässiger Transaktionen.", 4],
    ["Was macht GROUP BY?", "Fasst Zeilen mit gleichen Werten zu Gruppen zusammen, meist für Aggregatfunktionen wie COUNT oder SUM.", 5],
  ];
  await db.insert(s.flashcards).values(
    cards.map(([front, back, box], i) => ({ deckId: deck!.id, userId, front, back, box, dueDate: i < 5 ? today : addDays(today, box * 2) })),
  );

  // Detailplanung: Lernblöcke der nächsten Tage inkl. Zwischenziel
  await db.insert(s.studyBlocks).values([
    { userId, goalId: dbGoal.id, title: "SQL Joins wiederholen", startsAt: at(today, "18:00"), durationMinutes: 60 },
    { userId, goalId: mathe.id, title: "Übungsblatt 4", startsAt: at(addDays(today, 1), "19:00"), durationMinutes: 90 },
    { userId, goalId: bericht.id, title: "Gliederung Projektbericht fertig", startsAt: at(addDays(today, 3), "10:00"), durationMinutes: 120, isMilestone: true },
    { userId, goalId: dbGoal.id, title: "Normalformen", startsAt: at(addDays(today, 5), "18:00"), durationMinutes: 60 },
    { userId, goalId: mathe.id, title: "Probeklausur schreiben", startsAt: at(addDays(today, 10), "09:00"), durationMinutes: 120, isMilestone: true },
  ]);
}

async function main() {
  const emails = TEST_ACCOUNTS.map((a) => a.email);
  await db.delete(s.users).where(inArray(s.users.email, emails));
  for (const a of TEST_ACCOUNTS) {
    const [u] = await db
      .insert(s.users)
      .values({ email: a.email, name: a.name, passwordHash: await bcrypt.hash(a.password, 10) })
      .returning();
    if (a.demo) await seedDemo(u!.id);
    console.log(`Test-Account: ${a.email} / ${a.password}`);
  }
  await client.end();
}

void main();
