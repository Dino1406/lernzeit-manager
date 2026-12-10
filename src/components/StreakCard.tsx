"use client";

import clsx from "clsx";
import Link from "next/link";
import { STREAK_MIN_MINUTES, formatMinutes, type DinoMood, type Streak } from "@/lib/domain";
import { DINO_TEXT, Dino } from "./Dino";

const WEEKDAY = ["So", "Mo", "Di", "Mi", "Do", "Fr", "Sa"];

/** Lernserie (Tage in Folge) mit Wochenleiste und Lern-Dino. */
export function StreakCard({ streak, mood }: { streak: Streak; mood: DinoMood }) {
  return (
    <div className="card flex flex-col gap-5 sm:flex-row sm:items-center">
      <div className="flex shrink-0 items-center gap-4">
        <Dino mood={mood} size={112} />
        <div>
          <div className="flex items-baseline gap-1.5">
            <span className={clsx("text-4xl", !streak.learnedToday && "grayscale")} aria-hidden>
              🔥
            </span>
            <span className="text-4xl font-extrabold tabular-nums text-slate-900">{streak.current}</span>
          </div>
          <div className="text-sm font-semibold text-slate-700">{streak.current === 1 ? "Tag Lernserie" : "Tage Lernserie"}</div>
          <div className="text-xs text-slate-500">Rekord: {streak.longest} Tage</div>
        </div>
      </div>

      <div className="flex-1">
        <div className="relative mb-4 rounded-xl bg-emerald-50 px-4 py-3 text-sm text-emerald-900">
          <span className="absolute -left-1.5 top-5 hidden h-3 w-3 rotate-45 bg-emerald-50 sm:block" aria-hidden />
          {DINO_TEXT[mood](streak.current)}
        </div>
        <div className="flex justify-between gap-1">
          {streak.last7.map((d, i) => {
            const isToday = i === 6;
            const wd = WEEKDAY[new Date(`${d.day}T12:00:00Z`).getUTCDay()];
            return (
              <div key={d.day} className="flex flex-1 flex-col items-center gap-1" title={`${d.day}: ${formatMinutes(d.minutes)}`}>
                <span className={clsx("text-xs", isToday ? "font-bold text-slate-900" : "text-slate-500")}>{isToday ? "Heute" : wd}</span>
                <span
                  className={clsx(
                    "flex h-8 w-8 items-center justify-center rounded-full text-sm",
                    d.counts ? "bg-orange-400 text-white" : isToday ? "border-2 border-dashed border-orange-300" : "bg-slate-100 text-slate-300",
                  )}
                >
                  {d.counts ? "✓" : ""}
                </span>
              </div>
            );
          })}
        </div>
        {!streak.learnedToday && (
          <div className="mt-3 flex items-center gap-3 text-xs text-slate-500">
            <span>
              Heute: {formatMinutes(streak.todayMinutes)} von {STREAK_MIN_MINUTES} min
            </span>
            <Link href="/stoppuhr" className="btn-secondary ml-auto">
              Jetzt lernen
            </Link>
          </div>
        )}
      </div>
    </div>
  );
}
