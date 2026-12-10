"use client";

import Link from "next/link";
import { useMutation, useQuery, useQueryClient } from "@tanstack/react-query";
import { useRouter } from "next/navigation";
import { useTRPC } from "@/trpc/react";
import { Dot, Empty, ErrorText, Progress } from "@/components/ui";
import { Dino } from "@/components/Dino";

export default function DecksPage() {
  const trpc = useTRPC();
  const qc = useQueryClient();
  const router = useRouter();
  const decks = useQuery(trpc.flashcards.decks.queryOptions());
  const goals = useQuery(trpc.goals.list.queryOptions());
  const create = useMutation(
    trpc.flashcards.createDeck.mutationOptions({
      onSuccess: (d) => {
        qc.invalidateQueries();
        router.push(`/karteikarten/${d.id}`);
      },
    }),
  );
  const totalDue = (decks.data ?? []).reduce((s, d) => s + d.due, 0);

  return (
    <div className="space-y-6">
      <div className="flex flex-wrap items-center gap-3">
        <h1 className="h1">Karteikarten</h1>
        {totalDue > 0 && <span className="rounded-full bg-orange-100 px-2.5 py-0.5 text-sm font-semibold text-orange-700">{totalDue} heute fällig</span>}
      </div>

      <form
        className="card flex flex-wrap items-end gap-3"
        onSubmit={(e) => {
          e.preventDefault();
          const f = new FormData(e.currentTarget);
          create.mutate({ title: String(f.get("title")), goalId: (f.get("goalId") as string) || null });
        }}
      >
        <div className="min-w-56 flex-1">
          <label className="label">Neuer Stapel</label>
          <input name="title" className="input" required placeholder="z. B. Datenbanken – Grundbegriffe" />
        </div>
        <div className="min-w-56">
          <label className="label">Lernziel (Lernzeit wird dort gebucht)</label>
          <select name="goalId" className="input">
            <option value="">– ohne Lernziel –</option>
            {(goals.data ?? []).map((g) => <option key={g.id} value={g.id}>{g.title}</option>)}
          </select>
        </div>
        <button className="btn" disabled={create.isPending}>Stapel anlegen</button>
        <div className="w-full"><ErrorText error={create.error} /></div>
      </form>

      {decks.isLoading ? (
        <div className="muted">Lade …</div>
      ) : !decks.data?.length ? (
        <div className="card">
          <Empty>
            <div className="mb-3 flex justify-center"><Dino mood="neu" size={110} /></div>
            Noch keine Karteikarten. Lege oben deinen ersten Stapel an. Lerni fragt dich dann ab!
          </Empty>
        </div>
      ) : (
        <div className="grid gap-4 sm:grid-cols-2 lg:grid-cols-3">
          {decks.data.map(({ deck, goalTitle, goalColor, total, due, mastered }) => (
            <div key={deck.id} className="card flex flex-col">
              <Link href={`/karteikarten/${deck.id}`} className="text-base font-semibold hover:text-brand-700">{deck.title}</Link>
              <div className="mt-1 flex items-center gap-1.5 text-xs text-slate-500">
                {goalTitle ? (<><Dot color={goalColor ?? "#94a3b8"} />{goalTitle}</>) : "ohne Lernziel"}
              </div>
              <div className="mt-4 flex justify-between text-sm">
                <span>{total} Karten</span>
                <span className={due ? "font-semibold text-orange-600" : "text-slate-500"}>{due} fällig</span>
              </div>
              <Progress value={total ? (mastered / total) * 100 : 0} className="mt-2" color="#16a34a" />
              <div className="mt-1 text-xs text-slate-500">{mastered} von {total} sicher gelernt (Fach 5)</div>
              <div className="mt-4 flex gap-2">
                <Link href={`/karteikarten/${deck.id}/lernen`} className={due ? "btn flex-1" : "btn-secondary flex-1"}>
                  {due ? `Lernen (${due})` : "Üben"}
                </Link>
                <Link href={`/karteikarten/${deck.id}`} className="btn-ghost">Bearbeiten</Link>
              </div>
            </div>
          ))}
        </div>
      )}
    </div>
  );
}
