"use client";

import Link from "next/link";
import { useQuery } from "@tanstack/react-query";
import { useEffect, useRef, useState } from "react";
import { useTRPC } from "@/trpc/react";
import { fmtTime } from "./ui";

/** In-App-Erinnerungen (R07, R08), solange die App geöffnet ist; Abfrage jede Minute. */
export function ReminderBanner() {
  const trpc = useTRPC();
  const { data } = useQuery(trpc.account.reminders.queryOptions(undefined, { refetchInterval: 60_000 }));
  const [hidden, setHidden] = useState<string[]>([]);
  const notified = useRef(new Set<string>());

  const items = (data ?? []).filter((r) => !hidden.includes(r.kind === "block" ? r.id : "inactivity"));

  // Zusätzlich Browser-Benachrichtigung, falls erlaubt.
  useEffect(() => {
    if (typeof Notification === "undefined" || Notification.permission !== "granted") return;
    for (const r of data ?? []) {
      if (r.kind !== "block" || notified.current.has(r.id)) continue;
      notified.current.add(r.id);
      new Notification("Lernblock beginnt", { body: `${fmtTime(r.startsAt)} Uhr: ${r.title}` });
    }
  }, [data]);

  if (!items.length) return null;
  return (
    <div className="mb-6 space-y-2">
      {items.map((r) => {
        const key = r.kind === "block" ? r.id : "inactivity";
        return (
          <div key={key} className="flex items-center gap-3 rounded-xl border border-amber-200 bg-amber-50 px-4 py-3 text-sm text-amber-900">
            <span aria-hidden>{r.kind === "block" ? "🔔" : "💤"}</span>
            <span className="flex-1">
              {r.kind === "block" ? (
                <>
                  <strong>{r.isMilestone ? "Zwischenziel" : "Lernblock"}:</strong> {r.title} um {fmtTime(r.startsAt)} Uhr
                  {r.minutesUntil > 0 ? ` (in ${r.minutesUntil} min)` : " (jetzt)"}
                </>
              ) : (
                <>Du hast seit {r.days} Tagen keine Lernzeit erfasst. Schon 25 Minuten helfen, dranzubleiben.</>
              )}
            </span>
            <Link href="/stoppuhr" className="btn-secondary">Stoppuhr</Link>
            <button className="btn-ghost" onClick={() => setHidden((h) => [...h, key])} aria-label="Ausblenden">✕</button>
          </div>
        );
      })}
    </div>
  );
}
