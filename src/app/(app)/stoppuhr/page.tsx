"use client";

import Link from "next/link";
import { useMutation, useQuery, useQueryClient } from "@tanstack/react-query";
import { useState } from "react";
import { formatClock, formatMinutes } from "@/lib/domain";
import { useTRPC } from "@/trpc/react";
import { useActiveTimer } from "@/components/useActiveTimer";
import { Empty, ErrorText } from "@/components/ui";
import { Dino } from "@/components/Dino";

/** R04: Stoppuhr für ungestörte Lernzeit. Start mit höchstens zwei Klicks (Ziel wählen, Start). */
export default function StopwatchPage() {
  const trpc = useTRPC();
  const qc = useQueryClient();
  const goals = useQuery(trpc.goals.list.queryOptions());
  const { session, elapsedMs, isLoading } = useActiveTimer();
  const [goalId, setGoalId] = useState("");
  const [note, setNote] = useState("");
  const [saved, setSaved] = useState<number | null>(null);
  const invalidate = () => qc.invalidateQueries();

  const start = useMutation(trpc.sessions.start.mutationOptions({ onSuccess: () => (setSaved(null), invalidate()) }));
  const pause = useMutation(trpc.sessions.pause.mutationOptions({ onSuccess: invalidate }));
  const resume = useMutation(trpc.sessions.resume.mutationOptions({ onSuccess: invalidate }));
  const stop = useMutation(trpc.sessions.stop.mutationOptions({ onSuccess: (r) => (setSaved(r.netMinutes), setNote(""), invalidate()) }));
  const discard = useMutation(trpc.sessions.discard.mutationOptions({ onSuccess: invalidate }));

  const open = (goals.data ?? []).filter((g) => g.status !== "erreicht");
  const selected = goalId || open[0]?.id || "";
  const error = start.error ?? pause.error ?? resume.error ?? stop.error ?? discard.error;

  if (isLoading || goals.isLoading) return <div className="muted">Lade …</div>;
  if (!open.length && !session) {
    return (
      <div>
        <h1 className="h1 mb-6">Stoppuhr</h1>
        <div className="card"><Empty>Lege zuerst <Link href="/ziele" className="text-brand-600 underline">ein Lernziel</Link> an.</Empty></div>
      </div>
    );
  }

  return (
    <div>
      <h1 className="h1 mb-6">Stoppuhr</h1>
      <div className="card mx-auto max-w-xl text-center">
        {session ? (
          <>
            <div className="text-sm text-slate-500">
              <span className="font-medium" style={{ color: session.goalColor }}>●</span> {session.goalTitle}
            </div>
            <div className="my-4 text-7xl font-bold tabular-nums tracking-tight text-slate-900" aria-live="polite">{formatClock(elapsedMs)}</div>
            <div className="mb-6 text-sm font-medium text-slate-500">{session.status === "pausiert" ? "Pausiert – Pausen zählen nicht zur Lernzeit" : "Ungestörte Lernzeit läuft"}</div>
            <div className="flex flex-wrap justify-center gap-2">
              {session.status === "laeuft" ? (
                <button className="btn-secondary" onClick={() => pause.mutate()} disabled={pause.isPending}>❚❚ Pause</button>
              ) : (
                <button className="btn" onClick={() => resume.mutate()} disabled={resume.isPending}>▶ Weiter</button>
              )}
              <button className="btn" onClick={() => stop.mutate({ note })} disabled={stop.isPending}>■ Beenden und speichern</button>
              <button className="btn-danger" onClick={() => confirm("Messung verwerfen, ohne zu speichern?") && discard.mutate()}>Verwerfen</button>
            </div>
            <div className="mt-6 text-left">
              <label className="label" htmlFor="note">Notiz (optional)</label>
              <input id="note" className="input" value={note} onChange={(e) => setNote(e.target.value)} placeholder="z. B. Kapitel 4, Übungsaufgaben 1–5" />
            </div>
          </>
        ) : (
          <>
            {saved !== null && (
              <div className="mb-4 flex items-center gap-3 rounded-xl bg-green-50 p-3 text-left text-sm text-green-800">
                <Dino mood={saved > 0 ? "froh" : "wartet"} size={64} />
                <span>{saved > 0 ? `Stark! ${formatMinutes(saved)} Lernzeit gespeichert.` : "Unter einer Minute – es wurde 0 min gespeichert."}</span>
              </div>
            )}
            <div className="my-4 text-7xl font-bold tabular-nums tracking-tight text-slate-300">00:00</div>
            <div className="mx-auto flex max-w-sm gap-2">
              <select className="input" value={selected} onChange={(e) => setGoalId(e.target.value)} aria-label="Lernziel">
                {open.map((g) => <option key={g.id} value={g.id}>{g.title}</option>)}
              </select>
              <button className="btn shrink-0" onClick={() => start.mutate({ goalId: selected })} disabled={!selected || start.isPending}>▶ Start</button>
            </div>
            <p className="muted mt-6">
              Die Stoppuhr läuft auf dem Server weiter. Du kannst die Seite neu laden oder den Browser schließen, ohne dass die Messung verloren geht.
            </p>
          </>
        )}
        <ErrorText error={error} />
      </div>
    </div>
  );
}
