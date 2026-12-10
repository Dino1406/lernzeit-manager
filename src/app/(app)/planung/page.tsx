"use client";

import clsx from "clsx";
import Link from "next/link";
import { useMutation, useQuery, useQueryClient } from "@tanstack/react-query";
import { useMemo, useState } from "react";
import { isoWeek } from "@/lib/domain";
import { useTRPC } from "@/trpc/react";
import { Dot, Empty, ErrorText, fmtTime } from "@/components/ui";

export default function PlanningPage() {
  const [tab, setTab] = useState<"grob" | "detail">("grob");
  return (
    <div className="space-y-6">
      <div className="flex flex-wrap items-center gap-3">
        <h1 className="h1">Planung</h1>
        <div className="ml-auto inline-flex rounded-lg bg-brand-50 p-1 text-sm">
          {(["grob", "detail"] as const).map((t) => (
            <button key={t} onClick={() => setTab(t)} className={clsx("rounded-md px-3 py-1.5", tab === t ? "bg-white font-semibold shadow-sm" : "text-slate-600")}>
              {t === "grob" ? "Grobplanung (6 Monate)" : "Detailplanung (Monat)"}
            </button>
          ))}
        </div>
      </div>
      {tab === "grob" ? <WeeklyPlan /> : <DetailPlan />}
    </div>
  );
}

const fmtShort = (d: string) => `${Number(d.slice(8))}.${Number(d.slice(5, 7))}.`;

/** R02: Soll-Lernzeit je Ziel und Kalenderwoche. */
function WeeklyPlan() {
  const trpc = useTRPC();
  const qc = useQueryClient();
  const { data, isLoading } = useQuery(trpc.planning.weekly.queryOptions());
  const invalidate = () => qc.invalidateQueries();
  const setWeekly = useMutation(trpc.planning.setWeekly.mutationOptions({ onSuccess: invalidate }));
  const distribute = useMutation(trpc.planning.distribute.mutationOptions({ onSuccess: invalidate }));

  const planMap = useMemo(() => {
    const m = new Map<string, number>();
    for (const p of data?.plans ?? []) m.set(`${p.goalId}|${p.weekStart}`, p.plannedMinutes);
    return m;
  }, [data]);

  if (isLoading || !data) return <div className="muted">Lade …</div>;
  if (!data.goals.length) return <div className="card"><Empty>Lege zuerst <Link href="/ziele" className="text-brand-600 underline">ein Lernziel</Link> an.</Empty></div>;

  return (
    <div className="card">
      <p className="muted mb-4">
        Trage pro Woche die geplanten Stunden ein oder verteile die Soll-Stunden eines Ziels gleichmäßig bis zur Frist. Wochen nach der Frist sind ausgegraut.
      </p>
      <div className="overflow-x-auto">
        <table className="text-sm">
          <thead>
            <tr>
              <th className="sticky left-0 z-10 min-w-52 bg-white px-2 py-2 text-left text-xs text-slate-500">Lernziel</th>
              {data.weeks.map((w) => (
                <th key={w} className="px-1 py-2 text-center text-xs font-medium text-slate-500">
                  KW {isoWeek(w)}
                  <div className="font-normal">{fmtShort(w)}</div>
                </th>
              ))}
            </tr>
          </thead>
          <tbody>
            {data.goals.map((g) => {
              const planned = data.plans.filter((p) => p.goalId === g.id).reduce((s, p) => s + p.plannedMinutes, 0);
              return (
                <tr key={g.id} className="border-t border-slate-100">
                  <td className="sticky left-0 z-10 bg-white px-2 py-2">
                    <div className="flex items-center gap-2 font-medium"><Dot color={g.color} />{g.title}</div>
                    <div className="mt-0.5 flex items-center gap-2 text-xs text-slate-500">
                      <span className={planned / 60 < g.targetHours ? "text-amber-700" : "text-green-700"}>
                        {Math.round((planned / 60) * 10) / 10} / {g.targetHours} h geplant
                      </span>
                      <button className="text-brand-600 hover:underline" onClick={() => distribute.mutate({ goalId: g.id })} disabled={distribute.isPending}>
                        verteilen
                      </button>
                    </div>
                  </td>
                  {data.weeks.map((w) => {
                    const disabled = w > g.deadline;
                    const val = planMap.get(`${g.id}|${w}`);
                    return (
                      <td key={w} className="px-0.5 py-1">
                        <input
                          key={`${g.id}|${w}|${val ?? 0}`}
                          type="number"
                          min={0}
                          step={0.5}
                          disabled={disabled}
                          defaultValue={val ? val / 60 : ""}
                          aria-label={`Stunden ${g.title} KW ${isoWeek(w)}`}
                          className={clsx("w-14 rounded border border-slate-200 px-1 py-1 text-center tabular-nums", disabled && "bg-slate-100", val && "bg-brand-50")}
                          onBlur={(e) => {
                            const minutes = Math.round(Number(e.target.value || 0) * 60);
                            if (minutes !== (val ?? 0)) setWeekly.mutate({ goalId: g.id, weekStart: w, plannedMinutes: minutes });
                          }}
                        />
                      </td>
                    );
                  })}
                </tr>
              );
            })}
            <tr className="border-t border-slate-200 font-semibold">
              <td className="sticky left-0 bg-white px-2 py-2 text-xs text-slate-500">Summe pro Woche</td>
              {data.weeks.map((w) => {
                const sum = data.plans.filter((p) => p.weekStart === w).reduce((s, p) => s + p.plannedMinutes, 0);
                return <td key={w} className="text-center text-xs tabular-nums">{sum ? `${Math.round((sum / 60) * 10) / 10} h` : ""}</td>;
              })}
            </tr>
          </tbody>
        </table>
      </div>
      <ErrorText error={setWeekly.error ?? distribute.error} />
    </div>
  );
}

const monthKey = (d: Date) => `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, "0")}`;

/** R03: Lernblöcke und Zwischenziele für einen Monat. */
function DetailPlan() {
  const trpc = useTRPC();
  const qc = useQueryClient();
  const now = new Date();
  const next = new Date(now.getFullYear(), now.getMonth() + 1, 1);
  const [month, setMonth] = useState(monthKey(now));
  const goals = useQuery(trpc.goals.list.queryOptions());
  const blocks = useQuery(trpc.planning.blocks.queryOptions({ month }));
  const invalidate = () => qc.invalidateQueries();
  const create = useMutation(trpc.planning.createBlock.mutationOptions({ onSuccess: invalidate }));
  const toggle = useMutation(trpc.planning.toggleBlock.mutationOptions({ onSuccess: invalidate }));
  const del = useMutation(trpc.planning.deleteBlock.mutationOptions({ onSuccess: invalidate }));

  const byDay = useMemo(() => {
    const m = new Map<string, NonNullable<typeof blocks.data>>();
    for (const b of blocks.data ?? []) {
      const key = new Intl.DateTimeFormat("en-CA", { timeZone: "Europe/Berlin" }).format(b.startsAt);
      if (!key.startsWith(month)) continue;
      m.set(key, [...(m.get(key) ?? []), b]);
    }
    return [...m.entries()].sort(([a], [b]) => a.localeCompare(b));
  }, [blocks.data, month]);

  const goalById = new Map((goals.data ?? []).map((g) => [g.id, g]));
  if (!goals.data?.length) return <div className="card"><Empty>Lege zuerst <Link href="/ziele" className="text-brand-600 underline">ein Lernziel</Link> an.</Empty></div>;

  return (
    <div className="grid gap-6 lg:grid-cols-3">
      <form
        className="card space-y-3 self-start"
        onSubmit={(e) => {
          e.preventDefault();
          const f = new FormData(e.currentTarget);
          create.mutate(
            {
              goalId: String(f.get("goalId")),
              title: String(f.get("title")),
              startsAt: new Date(`${f.get("date")}T${f.get("time")}`),
              durationMinutes: Number(f.get("duration")),
              isMilestone: f.get("milestone") === "on",
            },
            { onSuccess: () => (e.target as HTMLFormElement).reset() },
          );
        }}
      >
        <h2 className="h2">Lernblock planen</h2>
        <div>
          <label className="label">Lernziel</label>
          <select name="goalId" className="input" required>
            {goals.data.filter((g) => g.status !== "erreicht").map((g) => <option key={g.id} value={g.id}>{g.title}</option>)}
          </select>
        </div>
        <div>
          <label className="label">Thema / Zwischenziel</label>
          <input name="title" className="input" required placeholder="z. B. Kapitel 3 durcharbeiten" />
        </div>
        <div className="grid grid-cols-2 gap-2">
          <div>
            <label className="label">Datum</label>
            <input name="date" type="date" className="input" required defaultValue={now.toISOString().slice(0, 10)} />
          </div>
          <div>
            <label className="label">Uhrzeit</label>
            <input name="time" type="time" className="input" required defaultValue="18:00" />
          </div>
        </div>
        <div>
          <label className="label">Dauer (Minuten)</label>
          <input name="duration" type="number" min={5} step={5} className="input" defaultValue={60} required />
        </div>
        <label className="flex items-center gap-2 text-sm"><input type="checkbox" name="milestone" /> Als Zwischenziel markieren</label>
        <button className="btn w-full" disabled={create.isPending}>Einplanen</button>
        <ErrorText error={create.error} />
      </form>

      <div className="card lg:col-span-2">
        <div className="mb-4 flex items-center gap-2">
          <h2 className="h2">Monatsplan</h2>
          <div className="ml-auto inline-flex rounded-lg bg-slate-100 p-1 text-sm">
            {[now, next].map((d) => (
              <button key={monthKey(d)} onClick={() => setMonth(monthKey(d))} className={clsx("rounded-md px-3 py-1", month === monthKey(d) ? "bg-white font-semibold shadow-sm" : "text-slate-600")}>
                {d.toLocaleDateString("de-DE", { month: "long", year: "numeric" })}
              </button>
            ))}
          </div>
        </div>
        {byDay.length === 0 ? (
          <Empty>Für diesen Monat ist noch nichts geplant.</Empty>
        ) : (
          <div className="space-y-4">
            {byDay.map(([day, items]) => (
              <div key={day}>
                <div className="mb-1 text-xs font-semibold uppercase tracking-wide text-slate-500">
                  {new Date(`${day}T12:00:00Z`).toLocaleDateString("de-DE", { weekday: "long", day: "2-digit", month: "2-digit" })}
                </div>
                <ul className="space-y-1.5">
                  {items.map((b) => {
                    const g = goalById.get(b.goalId);
                    return (
                      <li key={b.id} className="flex items-center gap-3 rounded-lg border-l-4 bg-slate-50 px-3 py-2 text-sm" style={{ borderColor: g?.color }}>
                        <input type="checkbox" checked={b.done} onChange={(e) => toggle.mutate({ id: b.id, done: e.target.checked })} aria-label="Erledigt" />
                        <span className="w-12 font-semibold tabular-nums">{fmtTime(b.startsAt)}</span>
                        <span className={clsx("flex-1", b.done && "text-slate-400 line-through")}>
                          {b.title}
                          {b.isMilestone && <span className="ml-2 rounded bg-brand-100 px-1.5 text-xs text-brand-700">Zwischenziel</span>}
                          <span className="block text-xs text-slate-500">{g?.title} · {b.durationMinutes} min</span>
                        </span>
                        <button className="btn-danger" onClick={() => del.mutate({ ids: [b.id] })} aria-label="Löschen">✕</button>
                      </li>
                    );
                  })}
                </ul>
              </div>
            ))}
          </div>
        )}
      </div>
    </div>
  );
}
