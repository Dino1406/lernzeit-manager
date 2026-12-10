"use client";

import clsx from "clsx";

export const GOAL_TYPES = {
  modul: "Modul",
  klausur: "Klausur",
  projektbericht: "Projektbericht",
  sonstiges: "Sonstiges",
} as const;

export const GOAL_STATUS = {
  offen: "Offen",
  in_arbeit: "In Arbeit",
  erreicht: "Erreicht",
} as const;

export function Progress({ value, color, className }: { value: number; color?: string; className?: string }) {
  return (
    <div className={clsx("h-2 overflow-hidden rounded-full bg-slate-200", className)} role="progressbar" aria-valuenow={value} aria-valuemin={0} aria-valuemax={100}>
      <div className="h-full rounded-full" style={{ width: `${Math.min(100, Math.max(0, value))}%`, background: value >= 100 ? "#16a34a" : (color ?? "#4f46e5") }} />
    </div>
  );
}

export function StatusBadge({ status }: { status: keyof typeof GOAL_STATUS }) {
  const cls = {
    offen: "bg-slate-100 text-slate-700",
    in_arbeit: "bg-amber-100 text-amber-800",
    erreicht: "bg-green-100 text-green-800",
  }[status];
  return <span className={clsx("rounded-full px-2 py-0.5 text-xs font-medium", cls)}>{GOAL_STATUS[status]}</span>;
}

export function Dot({ color }: { color: string }) {
  return <span className="inline-block h-2.5 w-2.5 shrink-0 rounded-full" style={{ background: color }} />;
}

export function ErrorText({ error }: { error?: { message: string } | null }) {
  if (!error) return null;
  return <p className="mt-2 text-sm text-red-600">{error.message}</p>;
}

export function Empty({ children }: { children: React.ReactNode }) {
  return <div className="py-8 text-center text-sm text-slate-500">{children}</div>;
}

export function Kpi({ label, value, sub, children }: { label: string; value: React.ReactNode; sub?: React.ReactNode; children?: React.ReactNode }) {
  return (
    <div className="card">
      <div className="muted">{label}</div>
      <div className="mt-1 text-2xl font-bold tabular-nums text-slate-900">{value}</div>
      {sub && <div className="mt-0.5 text-xs text-slate-500">{sub}</div>}
      {children}
    </div>
  );
}

export const fmtDate = (d: string | Date) =>
  new Intl.DateTimeFormat("de-DE", { day: "2-digit", month: "2-digit", year: "numeric", timeZone: "Europe/Berlin" }).format(
    typeof d === "string" ? new Date(`${d}T12:00:00Z`) : d,
  );

export const fmtDateTime = (d: Date) =>
  new Intl.DateTimeFormat("de-DE", { weekday: "short", day: "2-digit", month: "2-digit", hour: "2-digit", minute: "2-digit", timeZone: "Europe/Berlin" }).format(d);

export const fmtTime = (d: Date) =>
  new Intl.DateTimeFormat("de-DE", { hour: "2-digit", minute: "2-digit", timeZone: "Europe/Berlin" }).format(d);
