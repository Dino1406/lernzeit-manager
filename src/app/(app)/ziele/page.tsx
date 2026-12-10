"use client";

import { useMutation, useQuery, useQueryClient } from "@tanstack/react-query";
import { useState } from "react";
import { suggestedHours } from "@/lib/domain";
import { useTRPC } from "@/trpc/react";
import { Dot, Empty, ErrorText, GOAL_TYPES, Progress, StatusBadge, fmtDate } from "@/components/ui";

const COLORS = ["#4f46e5", "#0ea5e9", "#16a34a", "#f59e0b", "#e11d48", "#9333ea", "#0d9488", "#64748b"];
type GoalType = keyof typeof GOAL_TYPES;

type FormState = { id?: string; title: string; type: GoalType; deadline: string; targetHours: number; color: string };

const inMonths = (m: number) => {
  const d = new Date();
  d.setMonth(d.getMonth() + m);
  return d.toISOString().slice(0, 10);
};

export default function GoalsPage() {
  const trpc = useTRPC();
  const qc = useQueryClient();
  const [showArchived, setShowArchived] = useState(false);
  const goals = useQuery(trpc.goals.list.queryOptions({ includeArchived: showArchived }));
  const invalidate = () => qc.invalidateQueries();

  const empty: FormState = { title: "", type: "modul", deadline: inMonths(3), targetHours: 150, color: COLORS[(goals.data?.length ?? 0) % COLORS.length]! };
  const [form, setForm] = useState<FormState | null>(null);
  const [ects, setEcts] = useState(5);

  const create = useMutation(trpc.goals.create.mutationOptions({ onSuccess: () => (setForm(null), invalidate()) }));
  const update = useMutation(trpc.goals.update.mutationOptions({ onSuccess: () => (setForm(null), invalidate()) }));
  const setStatus = useMutation(trpc.goals.setStatus.mutationOptions({ onSuccess: invalidate }));
  const archive = useMutation(trpc.goals.setArchived.mutationOptions({ onSuccess: invalidate }));
  const remove = useMutation(trpc.goals.delete.mutationOptions({ onSuccess: invalidate }));

  const save = (e: React.FormEvent) => {
    e.preventDefault();
    if (!form) return;
    const { id, ...data } = form;
    if (id) update.mutate({ id, ...data });
    else create.mutate(data);
  };

  return (
    <div className="space-y-6">
      <div className="flex flex-wrap items-center gap-3">
        <h1 className="h1">Lernziele</h1>
        <label className="ml-auto flex items-center gap-2 text-sm text-slate-600">
          <input type="checkbox" checked={showArchived} onChange={(e) => setShowArchived(e.target.checked)} /> Archivierte anzeigen
        </label>
        {!form && <button className="btn" onClick={() => setForm(empty)}>+ Neues Lernziel</button>}
      </div>

      {form && (
        <form onSubmit={save} className="card grid gap-4 sm:grid-cols-2 lg:grid-cols-6">
          <div className="sm:col-span-2 lg:col-span-3">
            <label className="label">Titel</label>
            <input className="input" required value={form.title} onChange={(e) => setForm({ ...form, title: e.target.value })} placeholder="z. B. Datenbanken (IDBS01) bestehen" />
          </div>
          <div>
            <label className="label">Typ</label>
            <select className="input" value={form.type} onChange={(e) => setForm({ ...form, type: e.target.value as GoalType })}>
              {Object.entries(GOAL_TYPES).map(([k, v]) => <option key={k} value={k}>{v}</option>)}
            </select>
          </div>
          <div>
            <label className="label">Frist (max. 6 Monate)</label>
            <input className="input" type="date" required value={form.deadline} min={new Date().toISOString().slice(0, 10)} max={inMonths(6)} onChange={(e) => setForm({ ...form, deadline: e.target.value })} />
          </div>
          <div>
            <label className="label">Soll-Stunden</label>
            <input className="input" type="number" min={1} required value={form.targetHours} onChange={(e) => setForm({ ...form, targetHours: Number(e.target.value) })} />
          </div>
          {form.type === "modul" && (
            <div className="sm:col-span-2 lg:col-span-3 flex items-end gap-2 text-sm">
              <div className="w-24">
                <label className="label">ECTS</label>
                <input className="input" type="number" min={1} max={30} value={ects} onChange={(e) => setEcts(Number(e.target.value))} />
              </div>
              <button type="button" className="btn-secondary" onClick={() => setForm({ ...form, targetHours: suggestedHours(ects) })}>
                Vorschlag übernehmen ({suggestedHours(ects)} h = ECTS × 30)
              </button>
            </div>
          )}
          <div className={form.type === "modul" ? "lg:col-span-3" : "sm:col-span-2 lg:col-span-6"}>
            <label className="label">Farbe</label>
            <div className="flex gap-2">
              {COLORS.map((c) => (
                <button type="button" key={c} onClick={() => setForm({ ...form, color: c })} className="h-7 w-7 rounded-full ring-offset-2" style={{ background: c, boxShadow: form.color === c ? `0 0 0 2px white, 0 0 0 4px ${c}` : undefined }} aria-label={`Farbe ${c}`} />
              ))}
            </div>
          </div>
          <div className="flex gap-2 sm:col-span-2 lg:col-span-6">
            <button className="btn" disabled={create.isPending || update.isPending}>{form.id ? "Speichern" : "Anlegen"}</button>
            <button type="button" className="btn-ghost" onClick={() => setForm(null)}>Abbrechen</button>
          </div>
          <div className="sm:col-span-2 lg:col-span-6"><ErrorText error={create.error ?? update.error} /></div>
        </form>
      )}

      <div className="card overflow-x-auto">
        {goals.isLoading ? (
          <div className="muted">Lade …</div>
        ) : !goals.data?.length ? (
          <Empty>Noch keine Lernziele angelegt.</Empty>
        ) : (
          <table className="table">
            <thead>
              <tr>
                <th>Lernziel</th>
                <th>Frist</th>
                <th>Fortschritt</th>
                <th>Status</th>
                <th />
              </tr>
            </thead>
            <tbody>
              {goals.data.map((g) => {
                const pct = Math.min(100, Math.round((g.istMinutes / (g.targetHours * 60)) * 100));
                return (
                  <tr key={g.id} className={g.archived ? "opacity-50" : ""}>
                    <td>
                      <div className="flex items-center gap-2">
                        <Dot color={g.color} />
                        <span className="font-medium">{g.title}</span>
                      </div>
                      <div className="ml-4.5 text-xs text-slate-500">{GOAL_TYPES[g.type]}</div>
                    </td>
                    <td className="whitespace-nowrap">{fmtDate(g.deadline)}</td>
                    <td className="min-w-40">
                      <div className="text-xs tabular-nums text-slate-600">{(g.istMinutes / 60).toFixed(1)} / {g.targetHours} h</div>
                      <Progress value={pct} color={g.color} />
                    </td>
                    <td>
                      <select
                        className="input w-auto py-1"
                        value={g.status}
                        onChange={(e) => setStatus.mutate({ id: g.id, status: e.target.value as "offen" | "in_arbeit" | "erreicht" })}
                        aria-label="Status"
                      >
                        <option value="offen">Offen</option>
                        <option value="in_arbeit">In Arbeit</option>
                        <option value="erreicht">Erreicht ✓</option>
                      </select>
                      {g.status === "erreicht" && g.achievedAt && <div className="mt-1 text-xs text-green-700">am {fmtDate(g.achievedAt)}</div>}
                      <span className="sr-only"><StatusBadge status={g.status} /></span>
                    </td>
                    <td className="whitespace-nowrap text-right">
                      <button className="btn-ghost" onClick={() => setForm({ id: g.id, title: g.title, type: g.type, deadline: g.deadline, targetHours: g.targetHours, color: g.color })}>Bearbeiten</button>
                      <button className="btn-ghost" onClick={() => archive.mutate({ id: g.id, archived: !g.archived })}>{g.archived ? "Wiederherstellen" : "Archivieren"}</button>
                      <button className="btn-danger" onClick={() => confirm(`„${g.title}“ mit allen Lernzeiten und Planungen löschen?`) && remove.mutate({ id: g.id })}>Löschen</button>
                    </td>
                  </tr>
                );
              })}
            </tbody>
          </table>
        )}
      </div>
    </div>
  );
}
