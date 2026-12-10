"use client";

import clsx from "clsx";
import Link from "next/link";
import { useParams } from "next/navigation";
import { useMutation, useQuery, useQueryClient } from "@tanstack/react-query";
import { useEffect, useRef, useState } from "react";
import { formatMinutes } from "@/lib/domain";
import { useTRPC } from "@/trpc/react";
import { Dino } from "@/components/Dino";
import { Progress } from "@/components/ui";

/** Abfragemodus: Karte umdrehen, selbst bewerten. Fällige Karten zuerst, sonst freies Üben aller Karten. */
export default function LearnPage() {
  const { id } = useParams<{ id: string }>();
  const trpc = useTRPC();
  const qc = useQueryClient();
  const dueQ = useQuery(trpc.flashcards.due.queryOptions({ deckId: id }, { refetchOnWindowFocus: false, staleTime: Infinity }));
  const noneDue = dueQ.data && dueQ.data.cards.length === 0;
  const allQ = useQuery(trpc.flashcards.due.queryOptions({ deckId: id, all: true }, { enabled: !!noneDue, refetchOnWindowFocus: false, staleTime: Infinity }));
  const source = noneDue ? allQ.data : dueQ.data;

  const review = useMutation(trpc.flashcards.review.mutationOptions());
  const logRound = useMutation(trpc.flashcards.logRound.mutationOptions({ onSuccess: () => qc.invalidateQueries({ queryKey: trpc.dashboard.overview.queryKey() }) }));

  const [queue, setQueue] = useState<NonNullable<typeof source>["cards"]>([]);
  const [initial, setInitial] = useState(0);
  const [flipped, setFlipped] = useState(false);
  const [stats, setStats] = useState({ right: 0, wrong: 0 });
  const startedAt = useRef(new Date());
  const loaded = useRef(false);

  useEffect(() => {
    if (source && !loaded.current) {
      loaded.current = true;
      setQueue(source.cards);
      setInitial(source.cards.length);
      startedAt.current = new Date();
    }
  }, [source]);

  const done = loaded.current && queue.length === 0;

  useEffect(() => {
    if (done && stats.right + stats.wrong > 0 && logRound.status === "idle") {
      logRound.mutate({ deckId: id, startedAt: startedAt.current, cards: stats.right + stats.wrong });
    }
  }, [done, stats, id, logRound]);

  const card = queue[0];

  function answer(correct: boolean) {
    if (!card) return;
    review.mutate({ id: card.id, correct });
    setStats((s) => (correct ? { ...s, right: s.right + 1 } : { ...s, wrong: s.wrong + 1 }));
    setFlipped(false);
    // Nicht gewusste Karten kommen in dieser Runde später noch einmal dran.
    setQueue((q) => (correct ? q.slice(1) : [...q.slice(1), card]));
  }

  useEffect(() => {
    const onKey = (e: KeyboardEvent) => {
      if (done || !card) return;
      if (e.key === " ") { e.preventDefault(); setFlipped((f) => !f); }
      if (flipped && e.key === "ArrowRight") answer(true);
      if (flipped && e.key === "ArrowLeft") answer(false);
    };
    window.addEventListener("keydown", onKey);
    return () => window.removeEventListener("keydown", onKey);
  });

  if (!source) return <div className="muted">Lade …</div>;
  const deckTitle = source.deck.title;

  if (initial === 0) {
    return (
      <div className="card mx-auto max-w-xl text-center">
        <div className="flex justify-center"><Dino mood="neu" size={120} /></div>
        <p className="mt-2">Dieser Stapel hat noch keine Karten.</p>
        <Link href={`/karteikarten/${id}`} className="btn mt-4">Karten anlegen</Link>
      </div>
    );
  }

  if (done) {
    const total = stats.right + stats.wrong;
    const quote = total ? Math.round((stats.right / total) * 100) : 0;
    return (
      <div className="card mx-auto max-w-xl text-center">
        <div className="flex justify-center"><Dino mood={quote >= 80 ? "stolz" : "froh"} size={140} /></div>
        <h1 className="h1 mt-2">Runde geschafft!</h1>
        <p className="mt-2 text-slate-600">
          {initial} Karten gelernt · {stats.right} von {total} Antworten richtig ({quote} %)
        </p>
        {logRound.data && logRound.data.savedMinutes > 0 && (
          <p className="mt-2 text-sm text-green-700">{formatMinutes(logRound.data.savedMinutes)} Lernzeit gespeichert – zählt für deine Lernserie 🔥</p>
        )}
        <div className="mt-6 flex justify-center gap-2">
          <Link href="/karteikarten" className="btn">Zu den Stapeln</Link>
          <Link href="/" className="btn-secondary">Dashboard</Link>
        </div>
      </div>
    );
  }

  return (
    <div className="mx-auto max-w-2xl space-y-4">
      <div className="flex items-center gap-3">
        <Link href={`/karteikarten/${id}`} className="btn-ghost">← {deckTitle}</Link>
        <span className="ml-auto text-sm text-slate-500">{noneDue ? "Freies Üben" : "Fällige Karten"} · noch {queue.length}</span>
      </div>
      <Progress value={initial ? ((initial - new Set(queue.map((c) => c.id)).size) / initial) * 100 : 0} />

      <button
        type="button"
        onClick={() => setFlipped((f) => !f)}
        className={clsx(
          "flex min-h-72 w-full flex-col items-center justify-center rounded-2xl border-2 p-8 text-center shadow-sm transition",
          flipped ? "border-emerald-300 bg-emerald-50" : "border-slate-200 bg-white hover:border-brand-300",
        )}
        aria-label="Karte umdrehen"
      >
        <span className="mb-3 text-xs font-semibold uppercase tracking-wide text-slate-400">{flipped ? "Antwort" : `Frage · Fach ${card!.box}`}</span>
        <span className="whitespace-pre-line text-xl font-medium text-slate-900">{flipped ? card!.back : card!.front}</span>
        {!flipped && <span className="mt-6 text-sm text-slate-400">Klicken oder Leertaste zum Umdrehen</span>}
      </button>

      {flipped ? (
        <div className="grid grid-cols-2 gap-3">
          <button className="rounded-xl bg-red-50 py-3 font-semibold text-red-700 hover:bg-red-100" onClick={() => answer(false)}>✗ Nicht gewusst</button>
          <button className="rounded-xl bg-green-600 py-3 font-semibold text-white hover:bg-green-700" onClick={() => answer(true)}>✓ Gewusst</button>
        </div>
      ) : (
        <p className="text-center text-xs text-slate-400">Tastatur: Leertaste umdrehen · ← nicht gewusst · → gewusst</p>
      )}
    </div>
  );
}
