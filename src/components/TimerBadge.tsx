"use client";

import Link from "next/link";
import { formatClock } from "@/lib/domain";
import { useActiveTimer } from "./useActiveTimer";

export function TimerBadge() {
  const { session, elapsedMs } = useActiveTimer();
  if (!session) return null;
  return (
    <Link href="/stoppuhr" className="flex items-center gap-2 rounded-lg border border-brand-100 bg-brand-50 px-3 py-2 text-sm">
      <span className={session.status === "laeuft" ? "animate-pulse text-green-600" : "text-amber-600"}>●</span>
      <span className="truncate text-slate-700">{session.goalTitle}</span>
      <span className="ml-auto font-semibold tabular-nums text-brand-700">{formatClock(elapsedMs)}</span>
    </Link>
  );
}
