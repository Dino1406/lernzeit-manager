"use client";

import Link from "next/link";
import { useQuery } from "@tanstack/react-query";
import { Bar, BarChart, CartesianGrid, Legend, ResponsiveContainer, Tooltip, XAxis, YAxis } from "recharts";
import { formatMinutes } from "@/lib/domain";
import { useTRPC } from "@/trpc/react";
import { Dino } from "@/components/Dino";
import { StreakCard } from "@/components/StreakCard";
import { Dot, Empty, GOAL_TYPES, Kpi, Progress, StatusBadge, fmtDate, fmtTime } from "@/components/ui";

const h = (min: number | null) => (min === null ? null : Math.round((min / 60) * 10) / 10);

export default function DashboardPage() {
  const trpc = useTRPC();
  const { data, isLoading } = useQuery(trpc.dashboard.overview.queryOptions());

  if (isLoading || !data) return <div className="muted">Lade Dashboard …</div>;

  if (!data.goals.length && !data.achieved.length) {
    return (
      <div>
        <h1 className="h1 mb-6">Willkommen 👋</h1>
        <div className="card">
          <Empty>
            <div className="mb-3 flex justify-center"><Dino mood="neu" size={140} /></div>
            Hi, ich bin Lerni! Lege zuerst ein Lernziel an, zum Beispiel ein Modul oder eine Klausur.
            <div className="mt-4">
              <Link href="/ziele" className="btn">Erstes Lernziel anlegen</Link>
            </div>
          </Empty>
        </div>
      </div>
    );
  }

  const chart = data.weeks.map((w) => ({ name: w.label, Soll: h(w.sollMinutes), Ist: h(w.istMinutes) }));
  const nextDeadline = data.goals.filter((g) => g.status !== "erreicht" && g.daysLeft >= 0).sort((a, b) => a.daysLeft - b.daysLeft)[0];

  return (
    <div className="space-y-6">
      <h1 className="h1">Dashboard</h1>

      <StreakCard streak={data.streak} mood={data.mood} />

      <div className="grid gap-4 sm:grid-cols-2 lg:grid-cols-4">
        <Kpi label="Heute gelernt" value={formatMinutes(data.todayMinutes)} sub={`${data.blocksToday.filter((b) => !b.done).length} Lernblock/-blöcke offen`} />
        <Kpi label="Diese Woche (Ist / Soll)" value={`${h(data.week.ist)} / ${h(data.week.soll)} h`} sub={data.week.soll ? `${data.week.quote} % des Wochenziels` : "Kein Soll geplant"}>
          <Progress value={data.week.quote} className="mt-2" />
        </Kpi>
        <Kpi label="Offene Lernziele" value={data.openGoals} sub={`${data.achieved.length} erreicht`} />
        <Kpi
          label="Nächste Frist"
          value={nextDeadline ? `${nextDeadline.daysLeft} Tage` : "–"}
          sub={nextDeadline ? nextDeadline.title : "keine offene Frist"}
        />
      </div>

      <div className="card">
        <h2 className="h2 mb-4">Soll-Ist-Vergleich pro Woche (Stunden)</h2>
        <div className="h-72">
          <ResponsiveContainer width="100%" height="100%">
            <BarChart data={chart} margin={{ left: -10 }}>
              <CartesianGrid strokeDasharray="3 3" vertical={false} />
              <XAxis dataKey="name" tick={{ fontSize: 12 }} />
              <YAxis tick={{ fontSize: 12 }} unit=" h" />
              <Tooltip formatter={(v) => (v === null ? "–" : `${v} h`)} />
              <Legend />
              <Bar dataKey="Soll" fill="#c7d2fe" radius={[4, 4, 0, 0]} isAnimationActive={false} />
              <Bar dataKey="Ist" fill="#4f46e5" radius={[4, 4, 0, 0]} isAnimationActive={false} />
            </BarChart>
          </ResponsiveContainer>
        </div>
      </div>

      <div className="grid gap-6 lg:grid-cols-3">
        <div className="card lg:col-span-2">
          <h2 className="h2 mb-4">Fortschritt je Lernziel</h2>
          {data.goals.length === 0 ? (
            <Empty>Keine aktiven Lernziele.</Empty>
          ) : (
            <div className="space-y-4">
              {data.goals.map((g) => (
                <div key={g.id}>
                  <div className="flex flex-wrap items-center gap-2 text-sm">
                    <Dot color={g.color} />
                    <span className="font-medium">{g.title}</span>
                    <span className="text-xs text-slate-500">{GOAL_TYPES[g.type]}</span>
                    <StatusBadge status={g.status} />
                    <span className="ml-auto tabular-nums text-slate-600">
                      {h(g.istMinutes)} / {g.targetHours} h · {g.progress} %
                    </span>
                  </div>
                  <Progress value={g.progress} color={g.color} className="mt-1.5" />
                  <div className="mt-1 flex flex-wrap gap-x-4 text-xs text-slate-500">
                    <span>Frist {fmtDate(g.deadline)}</span>
                    {g.sollToDate.soll > 0 && (
                      <span className={g.sollToDate.diff < 0 ? "text-red-600" : "text-green-700"}>
                        Soll bis heute {h(g.sollToDate.soll)} h ({g.sollToDate.diff < 0 ? "Rückstand" : "Vorsprung"} {formatMinutes(Math.abs(g.sollToDate.diff))})
                      </span>
                    )}
                    {g.catchUpPerWeek > 0 && g.sollToDate.diff < 0 && (
                      <span>Vorschlag: {formatMinutes(g.catchUpPerWeek)} pro Woche bis zur Frist</span>
                    )}
                  </div>
                </div>
              ))}
            </div>
          )}
        </div>

        <div className="space-y-6">
          <div className="card">
            <h2 className="h2 mb-3">Heute geplant</h2>
            {data.blocksToday.length === 0 ? (
              <p className="muted">Nichts geplant. <Link href="/planung" className="text-brand-600 hover:underline">Zur Planung</Link></p>
            ) : (
              <ul className="space-y-2 text-sm">
                {data.blocksToday.map((b) => (
                  <li key={b.id} className={b.done ? "text-slate-400 line-through" : ""}>
                    <span className="font-semibold tabular-nums">{fmtTime(b.startsAt)}</span> {b.title}
                    {b.isMilestone && <span className="ml-1 rounded bg-brand-50 px-1 text-xs text-brand-700">Zwischenziel</span>}
                  </li>
                ))}
              </ul>
            )}
          </div>
          <div className="card">
            <h2 className="h2 mb-3">Erreichte Ziele 🏆</h2>
            {data.achieved.length === 0 ? (
              <p className="muted">Noch keine. Markiere ein Ziel unter „Lernziele“ als erreicht.</p>
            ) : (
              <ul className="space-y-2 text-sm">
                {data.achieved.map((g) => (
                  <li key={g.id} className="flex items-center gap-2">
                    <Dot color={g.color} />
                    <span className="flex-1">{g.title}</span>
                    <span className="text-xs text-slate-500">{g.achievedAt ? fmtDate(g.achievedAt) : ""}</span>
                  </li>
                ))}
              </ul>
            )}
          </div>
        </div>
      </div>
    </div>
  );
}
