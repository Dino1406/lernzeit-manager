"use client";

import { useQuery } from "@tanstack/react-query";
import { useEffect, useState } from "react";
import { netDurationMs } from "@/lib/domain";
import { useTRPC } from "@/trpc/react";

/** Laufende Stoppuhr; die Anzeige wird jede Sekunde aus den gespeicherten Zeitpunkten neu berechnet. */
export function useActiveTimer() {
  const trpc = useTRPC();
  const q = useQuery(trpc.sessions.active.queryOptions(undefined, { refetchInterval: 30_000 }));
  const [now, setNow] = useState(() => Date.now());
  const [offset, setOffset] = useState(0);

  useEffect(() => {
    if (q.data?.serverNow) setOffset(new Date(q.data.serverNow).getTime() - Date.now());
  }, [q.data?.serverNow]);

  useEffect(() => {
    if (!q.data) return;
    const id = setInterval(() => setNow(Date.now()), 1000);
    return () => clearInterval(id);
  }, [q.data]);

  const s = q.data;
  const elapsedMs = s ? netDurationMs(s.startedAt, null, s.pauses, new Date(now + offset)) : 0;
  return { session: s, elapsedMs, isLoading: q.isLoading };
}
