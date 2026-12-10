"use client";

import clsx from "clsx";
import Link from "next/link";
import { usePathname } from "next/navigation";
import { useState } from "react";
import { TimerBadge } from "./TimerBadge";

const LINKS = [
  { href: "/", label: "Dashboard", icon: "📊" },
  { href: "/stoppuhr", label: "Stoppuhr", icon: "⏱" },
  { href: "/ziele", label: "Lernziele", icon: "🎯" },
  { href: "/planung", label: "Planung", icon: "🗓" },
  { href: "/karteikarten", label: "Karteikarten", icon: "🗂" },
  { href: "/sitzungen", label: "Lernzeiten", icon: "📝" },
  { href: "/einstellungen", label: "Einstellungen", icon: "⚙️" },
];

export function Nav({ name, logout }: { name: string; logout: React.ReactNode }) {
  const path = usePathname();
  const [open, setOpen] = useState(false);
  return (
    <aside className="border-b border-slate-200 bg-white md:sticky md:top-0 md:h-screen md:w-60 md:shrink-0 md:border-b-0 md:border-r">
      <div className="flex items-center justify-between p-4">
        <Link href="/" className="text-lg font-bold">⏱ Lernzeit-Manager</Link>
        <button className="btn-ghost md:hidden" onClick={() => setOpen((o) => !o)} aria-label="Menü">☰</button>
      </div>
      <div className={clsx("px-3 pb-4 md:block", open ? "block" : "hidden")}>
        <TimerBadge />
        <nav className="mt-2 space-y-0.5">
          {LINKS.map((l) => {
            const active = l.href === "/" ? path === "/" : path.startsWith(l.href);
            return (
              <Link
                key={l.href}
                href={l.href}
                onClick={() => setOpen(false)}
                className={clsx(
                  "flex items-center gap-2 rounded-lg px-3 py-2 text-sm",
                  active ? "bg-brand-50 font-semibold text-brand-700" : "text-slate-600 hover:bg-slate-100",
                )}
              >
                <span aria-hidden>{l.icon}</span>
                {l.label}
              </Link>
            );
          })}
        </nav>
        <div className="mt-6 border-t border-slate-100 pt-3 text-sm">
          <div className="truncate px-2 pb-1 text-slate-500">{name}</div>
          {logout}
        </div>
      </div>
    </aside>
  );
}
