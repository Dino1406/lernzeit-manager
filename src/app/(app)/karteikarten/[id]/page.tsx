"use client";

import Link from "next/link";
import { useParams, useRouter } from "next/navigation";
import { useMutation, useQuery, useQueryClient } from "@tanstack/react-query";
import { useState } from "react";
import { LEITNER_BOXES, LEITNER_INTERVALS } from "@/lib/domain";
import { useTRPC } from "@/trpc/react";
import { Empty, ErrorText, fmtDate } from "@/components/ui";

export default function DeckPage() {
  const { id } = useParams<{ id: string }>();
  const trpc = useTRPC();
  const qc = useQueryClient();
  const router = useRouter();
  const q = useQuery(trpc.flashcards.deck.queryOptions({ id }));
  const goals = useQuery(trpc.goals.list.queryOptions());
  const invalidate = () => qc.invalidateQueries();
  const create = useMutation(trpc.flashcards.createCard.mutationOptions({ onSuccess: invalidate }));
  const update = useMutation(trpc.flashcards.updateCard.mutationOptions({ onSuccess: () => (setEdit(null), invalidate()) }));
  const del = useMutation(trpc.flashcards.deleteCard.mutationOptions({ onSuccess: invalidate }));
  const updDeck = useMutation(trpc.flashcards.updateDeck.mutationOptions({ onSuccess: invalidate }));
  const delDeck = useMutation(trpc.flashcards.deleteDeck.mutationOptions({ onSuccess: () => router.push("/karteikarten") }));
  const [edit, setEdit] = useState<{ id: string; front: string; back: string } | null>(null);

  if (q.isLoading) return <div className="muted">Lade …</div>;
  if (!q.data) return <div className="card"><Empty>Stapel nicht gefunden. <Link href="/karteikarten" className="text-brand-600 underline">Zurück</Link></Empty></div>;
  const { deck, cards, today } = q.data;
  const due = cards.filter((c) => c.dueDate <= today).length;
  const perBox = Array.from({ length: LEITNER_BOXES }, (_, i) => cards.filter((c) => c.box === i + 1).length);

  return (
    <div className="space-y-6">
      <div className="flex flex-wrap items-center gap-3">
        <Link href="/karteikarten" className="btn-ghost">← Stapel</Link>
        <h1 className="h1">{deck.title}</h1>
        <Link href={`/karteikarten/${deck.id}/lernen`} className="btn ml-auto">{due ? `Lernen (${due} fällig)` : "Alle üben"}</Link>
      </div>

      <div className="card">
        <h2 className="h2 mb-3">Lernkartei (Leitner-System)</h2>
        <div className="grid grid-cols-5 gap-2 text-center">
          {perBox.map((n, i) => (
            <div key={i} className="rounded-lg border border-slate-200 p-3">
              <div className="text-xs text-slate-500">Fach {i + 1}</div>
              <div className="text-2xl font-bold tabular-nums">{n}</div>
              <div className="text-xs text-slate-400">alle {LEITNER_INTERVALS[i]} {LEITNER_INTERVALS[i] === 1 ? "Tag" : "Tage"}</div>
            </div>
          ))}
        </div>
        <p className="muted mt-3">Gewusste Karten wandern ein Fach weiter und kommen seltener dran. Nicht gewusste Karten gehen zurück in Fach 1.</p>
      </div>

      <div className="grid gap-6 lg:grid-cols-3">
        <div className="space-y-6 self-start">
          <form
            className="card space-y-3"
            onSubmit={(e) => {
              e.preventDefault();
              const form = e.currentTarget;
              const f = new FormData(form);
              create.mutate(
                { deckId: deck.id, front: String(f.get("front")), back: String(f.get("back")) },
                { onSuccess: () => { form.reset(); (form.elements.namedItem("front") as HTMLTextAreaElement).focus(); } },
              );
            }}
          >
            <h2 className="h2">Neue Karte</h2>
            <div>
              <label className="label">Vorderseite (Frage)</label>
              <textarea name="front" className="input" rows={2} required />
            </div>
            <div>
              <label className="label">Rückseite (Antwort)</label>
              <textarea name="back" className="input" rows={3} required />
            </div>
            <button className="btn w-full" disabled={create.isPending}>Karte hinzufügen</button>
            <ErrorText error={create.error} />
          </form>

          <form
            className="card space-y-3"
            onSubmit={(e) => {
              e.preventDefault();
              const f = new FormData(e.currentTarget);
              updDeck.mutate({ id: deck.id, title: String(f.get("title")), goalId: (f.get("goalId") as string) || null });
            }}
          >
            <h2 className="h2">Stapel</h2>
            <input name="title" className="input" defaultValue={deck.title} required />
            <select name="goalId" className="input" defaultValue={deck.goalId ?? ""}>
              <option value="">– ohne Lernziel –</option>
              {(goals.data ?? []).map((g) => <option key={g.id} value={g.id}>{g.title}</option>)}
            </select>
            <div className="flex gap-2">
              <button className="btn-secondary">Speichern</button>
              <button type="button" className="btn-danger ml-auto" onClick={() => confirm("Stapel mit allen Karten löschen?") && delDeck.mutate({ id: deck.id })}>Stapel löschen</button>
            </div>
          </form>
        </div>

        <div className="card lg:col-span-2">
          <h2 className="h2 mb-3">{cards.length} Karten</h2>
          {!cards.length ? (
            <Empty>Noch keine Karten. Füge links deine erste Karte hinzu.</Empty>
          ) : (
            <ul className="divide-y divide-slate-100">
              {cards.map((c) =>
                edit?.id === c.id ? (
                  <li key={c.id} className="space-y-2 py-3">
                    <textarea className="input" rows={2} value={edit.front} onChange={(e) => setEdit({ ...edit, front: e.target.value })} />
                    <textarea className="input" rows={3} value={edit.back} onChange={(e) => setEdit({ ...edit, back: e.target.value })} />
                    <div className="flex gap-2">
                      <button className="btn-secondary" onClick={() => update.mutate(edit)}>Speichern</button>
                      <button className="btn-ghost" onClick={() => setEdit(null)}>Abbrechen</button>
                    </div>
                  </li>
                ) : (
                  <li key={c.id} className="flex gap-3 py-3 text-sm">
                    <span className="mt-0.5 h-6 shrink-0 rounded bg-slate-100 px-1.5 text-xs leading-6 text-slate-600">F{c.box}</span>
                    <div className="min-w-0 flex-1">
                      <div className="font-medium">{c.front}</div>
                      <div className="whitespace-pre-line text-slate-500">{c.back}</div>
                      <div className="mt-1 text-xs text-slate-400">
                        {c.dueDate <= today ? "heute fällig" : `fällig am ${fmtDate(c.dueDate)}`}
                        {c.reviewCount > 0 && ` · ${c.correctCount}/${c.reviewCount} richtig`}
                      </div>
                    </div>
                    <div className="shrink-0">
                      <button className="btn-ghost" onClick={() => setEdit({ id: c.id, front: c.front, back: c.back })}>Bearbeiten</button>
                      <button className="btn-danger" onClick={() => del.mutate({ id: c.id })} aria-label="Löschen">✕</button>
                    </div>
                  </li>
                ),
              )}
            </ul>
          )}
        </div>
      </div>
    </div>
  );
}
