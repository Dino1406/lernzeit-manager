import { describe, expect, it } from "vitest";
import {
  addDays,
  computeStreak,
  dinoMood,
  catchUpPerWeek,
  distributeEvenly,
  dueBlockReminders,
  goalProgress,
  inactivityDays,
  isAllowedEmail,
  isoWeek,
  leitnerNext,
  netMinutes,
  sollIst,
  validateDeadline,
  weekStart,
  weeksBetween,
} from "@/lib/domain";

const t = (s: string) => new Date(s);

describe("Netto-Lernzeit (Stoppuhr, R04)", () => {
  it("zählt die Zeit ohne Pausen", () => {
    expect(netMinutes(t("2026-12-10T10:00:00Z"), t("2026-12-10T11:30:00Z"), [])).toBe(90);
  });

  it("zieht abgeschlossene Pausen ab", () => {
    const pauses = [
      { startedAt: t("2026-12-10T10:30:00Z"), endedAt: t("2026-12-10T10:40:00Z") },
      { startedAt: t("2026-12-10T11:00:00Z"), endedAt: t("2026-12-10T11:05:00Z") },
    ];
    expect(netMinutes(t("2026-12-10T10:00:00Z"), t("2026-12-10T11:30:00Z"), pauses)).toBe(75);
  });

  it("zieht eine noch laufende Pause bis jetzt ab", () => {
    const pauses = [{ startedAt: t("2026-12-10T10:20:00Z"), endedAt: null }];
    expect(netMinutes(t("2026-12-10T10:00:00Z"), null, pauses, t("2026-12-10T10:50:00Z"))).toBe(20);
  });

  it("bleibt nach Reload korrekt, weil nur Zeitpunkte gespeichert werden", () => {
    const start = t("2026-12-10T08:00:00Z");
    expect(netMinutes(start, null, [], t("2026-12-10T08:45:00Z"))).toBe(45);
  });

  it("liefert nie negative Werte", () => {
    expect(netMinutes(t("2026-12-10T10:00:00Z"), t("2026-12-10T09:00:00Z"), [])).toBe(0);
  });
});

describe("Kalender", () => {
  it("findet den Montag einer Woche", () => {
    expect(weekStart("2026-12-10")).toBe("2026-12-07");
    expect(weekStart("2026-12-13")).toBe("2026-12-07");
    expect(weekStart("2026-12-14")).toBe("2026-12-14");
  });

  it("listet Wochen bis zur Frist", () => {
    expect(weeksBetween("2026-12-10", "2026-12-28")).toEqual(["2026-12-07", "2026-12-14", "2026-12-21", "2026-12-28"]);
  });

  it("rechnet über den Jahreswechsel", () => {
    expect(addDays("2026-12-31", 1)).toBe("2027-01-01");
    expect(isoWeek("2027-01-04")).toBe(1);
  });
});

describe("Lernziele (R01)", () => {
  it("akzeptiert eine Frist innerhalb von sechs Monaten", () => {
    expect(validateDeadline("2027-06-01", "2026-12-10")).toEqual({ ok: true });
  });

  it("lehnt Fristen über sechs Monate ab", () => {
    expect(validateDeadline("2027-06-11", "2026-12-10").ok).toBe(false);
  });

  it("lehnt Fristen in der Vergangenheit ab", () => {
    expect(validateDeadline("2026-12-09", "2026-12-10").ok).toBe(false);
  });

  it("begrenzt den Fortschritt auf 100 %", () => {
    expect(goalProgress(600, 5)).toBe(100);
    expect(goalProgress(150, 5)).toBe(50);
  });
});

describe("Planung und Soll-Ist (R02, R06, R11)", () => {
  it("verteilt Soll-Stunden vollständig auf die Wochen", () => {
    const plan = distributeEvenly(10, "2026-12-10", "2026-12-28");
    expect(plan).toHaveLength(4);
    expect(plan.reduce((s, p) => s + p.plannedMinutes, 0)).toBe(600);
  });

  it("berechnet die Quote", () => {
    expect(sollIst(120, 90)).toEqual({ soll: 120, ist: 90, diff: -30, quote: 75 });
    expect(sollIst(0, 30).quote).toBe(0);
  });

  it("schlägt Nachholzeit pro Woche vor", () => {
    expect(catchUpPerWeek(10, 300, "2026-12-10", "2026-12-28")).toBe(75);
    expect(catchUpPerWeek(10, 700, "2026-12-10", "2026-12-28")).toBe(0);
  });
});

describe("Erinnerungen (R07, R08)", () => {
  const now = t("2026-12-10T18:00:00Z");
  it("erinnert an Blöcke im Zeitfenster genau einmal", () => {
    const blocks = [
      { id: 1, startsAt: t("2026-12-10T18:20:00Z"), done: false, remindedAt: null },
      { id: 2, startsAt: t("2026-12-10T19:00:00Z"), done: false, remindedAt: null },
      { id: 3, startsAt: t("2026-12-10T18:10:00Z"), done: false, remindedAt: now },
      { id: 4, startsAt: t("2026-12-10T18:05:00Z"), done: true, remindedAt: null },
    ];
    expect(dueBlockReminders(blocks, now).map((b) => b.id)).toEqual([1]);
  });

  it("meldet ungeplante Inaktivität", () => {
    expect(inactivityDays("2026-12-06", "2026-12-10", true, 3)).toBe(4);
    expect(inactivityDays("2026-12-09", "2026-12-10", true, 3)).toBeNull();
    expect(inactivityDays(null, "2026-12-10", false, 3)).toBeNull();
  });
});

describe("Registrierung", () => {
  it("erlaubt nur IU-Adressen", () => {
    const allowed = ["iu-study.org", "iu.org"];
    expect(isAllowedEmail("max.muster@iu-study.org", allowed)).toBe(true);
    expect(isAllowedEmail("max@gmail.com", allowed)).toBe(false);
  });
});


describe("Lernserie und Lern-Dino", () => {
  const m = (entries: [string, number][]) => new Map(entries);

  it("zählt aufeinanderfolgende Lerntage inklusive heute", () => {
    const s = computeStreak(m([["2026-12-08", 30], ["2026-12-09", 20], ["2026-12-10", 15]]), "2026-12-10");
    expect(s.current).toBe(3);
    expect(s.learnedToday).toBe(true);
  });

  it("lässt die Serie bestehen, wenn heute noch nicht gelernt wurde", () => {
    const s = computeStreak(m([["2026-12-08", 30], ["2026-12-09", 20]]), "2026-12-10");
    expect(s.current).toBe(2);
    expect(dinoMood(s)).toBe("wartet");
  });

  it("reißt nach einem verpassten Tag ab und merkt sich die längste Serie", () => {
    const s = computeStreak(m([["2026-12-01", 30], ["2026-12-02", 30], ["2026-12-03", 30], ["2026-12-08", 30]]), "2026-12-10");
    expect(s.current).toBe(0);
    expect(s.longest).toBe(3);
    expect(dinoMood(s)).toBe("traurig");
  });

  it("zählt Tage unter der Mindestzeit nicht", () => {
    const s = computeStreak(m([["2026-12-09", 10], ["2026-12-10", 40]]), "2026-12-10");
    expect(s.current).toBe(1);
    expect(s.last7.at(-2)).toEqual({ day: "2026-12-09", minutes: 10, counts: false });
  });

  it("ist bei jeder vollen Woche stolz", () => {
    expect(dinoMood({ current: 7, learnedToday: true, longest: 7 })).toBe("stolz");
    expect(dinoMood({ current: 0, learnedToday: false, longest: 0 })).toBe("neu");
  });
});

describe("Karteikarten (Leitner-System)", () => {
  it("schiebt gewusste Karten ein Fach weiter", () => {
    expect(leitnerNext(1, true, "2026-12-10")).toEqual({ box: 2, dueDate: "2026-12-12" });
    expect(leitnerNext(3, true, "2026-12-10")).toEqual({ box: 4, dueDate: "2026-12-18" });
  });

  it("bleibt höchstens in Fach 5", () => {
    expect(leitnerNext(5, true, "2026-12-10")).toEqual({ box: 5, dueDate: "2026-12-26" });
  });

  it("setzt nicht gewusste Karten auf Fach 1 und heute fällig", () => {
    expect(leitnerNext(4, false, "2026-12-10")).toEqual({ box: 1, dueDate: "2026-12-10" });
  });
});
