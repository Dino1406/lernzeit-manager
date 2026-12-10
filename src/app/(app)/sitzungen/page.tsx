"use client";

import { useMutation, useQuery, useQueryClient } from "@tanstack/react-query";
import { useState } from "react";
import { formatMinutes } from "@/lib/domain";
import { useTRPC } from "@/trpc/react";
import { Dot, Empty, ErrorText, fmtDateTime } from "@/components/ui";

/** R09: Lernzeiten einsehen, nachtragen und korrigieren. */
export default function SessionsPage() {
  const trpc = useTRPC();
  const qc = useQueryClient();
  const [filter, setFilter] = useState("");
  const goals = useQuery(trpc.goals.list.queryOptions({ includeArchived: true }));
  const history = useQuery(trpc.sessions.history.queryOptions(filter ? { goalId: filter } : undefined));
  const invalidate = () => qc.invalidateQueries();
  const add = useMutation(trpc.sessions.addManual.mutationOptions({ onSuccess: invalidate }));
  const correct = useMutation(trpc.sessions.correct.mutationOptions({ onSuccess: () => (setEdit(null), invalidate()) }));
  const del = useMutation(trpc.sessions.delete.mutationOptions({ onSuccess: invalidate }));
  const [edit, setEdit] = useState<{ id: string; goalId: string; netMinutes: number; note: string } | null>(null);

  const total = (history.data ?? []).reduce((s, r) => s + r.session.netMinutes, 0);
  const nowLocal = new Date(Date.now() - new Date().getTimezoneOffset() * 60000).toISOString().slice(0, 16);

  return (
    <div className="space-y-6">
      <h1 className="h1">Lernzeiten</h1>

      <form
        className="card grid items-end gap-3 sm:grid-cols-2 lg:grid-cols-5"
        onSubmit={(e) => {
          e.preventDefault();
          const f = new FormData(e.currentTarget);
          add.mutate(
            { goalId: String(f.get("goalId")), startedAt: new Date(String(f.get("startedAt"))), netMinutes: Number(f.get("minutes")), note: String(f.get("note")) },
            { onSuccess: () => (e.target as HTMLFormElement).reset() },
          );
        }}
      >
        <div>
          <label className="label">Lernziel</label>
          <select name="goalId" className="input" required>
            {(goals.data ?? []).filter((g) => !g.archived).map((g) => <option key={g.id} value={g.id}>{g.title}</option>)}
          </select>
        </div>
        <div>
          <label className="label">Beginn</label>
          <input name="startedAt" type="datetime-local" className="input" required defaultValue={nowLocal} max={nowLocal} />
        </div>
        <div>
          <label className="label">Netto-Minuten</label>
          <input name="minutes" type="number" min={1} max={720} className="input" required defaultValue={45} />
        </div>
        <div>
          <label className="label">Notiz</label>
          <input name="note" className="input" placeholder="optional" />
        </div>
        <button className="btn" disabled={add.isPending || !goals.data?.length}>Nachtragen</button>
        <div className="sm:col-span-2 lg:col-span-5"><ErrorText error={add.error} /></div>
      </form>

      <div className="card overflow-x-auto">
        <div className="mb-3 flex flex-wrap items-center gap-3">
          <h2 className="h2">Verlauf</h2>
          <span className="muted">{formatMinutes(total)} gesamt</span>
          <select className="input ml-auto w-auto" value={filter} onChange={(e) => setFilter(e.target.value)} aria-label="Filter">
            <option value="">Alle Lernziele</option>
            {(goals.data ?? []).map((g) => <option key={g.id} value={g.id}>{g.title}</option>)}
          </select>
        </div>
        {!history.data?.length ? (
          <Empty>Noch keine Lernzeiten erfasst.</Empty>
        ) : (
          <table className="table">
            <thead>
              <tr>
                <th>Beginn</th>
                <th>Lernziel</th>
                <th>Notiz</th>
                <th className="text-right">Netto</th>
                <th />
              </tr>
            </thead>
            <tbody>
              {history.data.map(({ session: s, goalTitle, goalColor }) =>
                edit?.id === s.id ? (
                  <tr key={s.id} className="bg-brand-50/50">
                    <td>{fmtDateTime(s.startedAt)}</td>
                    <td>
                      <select className="input py-1" value={edit.goalId} onChange={(e) => setEdit({ ...edit, goalId: e.target.value })}>
                        {(goals.data ?? []).map((g) => <option key={g.id} value={g.id}>{g.title}</option>)}
                      </select>
                    </td>
                    <td><input className="input py-1" value={edit.note} onChange={(e) => setEdit({ ...edit, note: e.target.value })} /></td>
                    <td><input type="number" min={1} max={720} className="input w-20 py-1 text-right" value={edit.netMinutes} onChange={(e) => setEdit({ ...edit, netMinutes: Number(e.target.value) })} /></td>
                    <td className="whitespace-nowrap text-right">
                      <button className="btn-secondary" onClick={() => correct.mutate(edit)}>Speichern</button>
                      <button className="btn-ghost" onClick={() => setEdit(null)}>Abbrechen</button>
                    </td>
                  </tr>
                ) : (
                  <tr key={s.id}>
                    <td className="whitespace-nowrap">{fmtDateTime(s.startedAt)}</td>
                    <td><span className="flex items-center gap-2"><Dot color={goalColor} />{goalTitle}</span></td>
                    <td className="text-slate-500">
                      {s.note}
                      {s.corrected && <span className="ml-1 rounded bg-slate-100 px-1 text-xs">nachgetragen/korrigiert</span>}
                    </td>
                    <td className="text-right tabular-nums">{formatMinutes(s.netMinutes)}</td>
                    <td className="whitespace-nowrap text-right">
                      <button className="btn-ghost" onClick={() => setEdit({ id: s.id, goalId: s.goalId, netMinutes: s.netMinutes, note: s.note })}>Korrigieren</button>
                      <button className="btn-danger" onClick={() => confirm("Lernzeit löschen?") && del.mutate({ ids: [s.id] })}>Löschen</button>
                    </td>
                  </tr>
                ),
              )}
            </tbody>
          </table>
        )}
        <ErrorText error={correct.error ?? del.error} />
      </div>
    </div>
  );
}
