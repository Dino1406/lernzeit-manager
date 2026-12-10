"use client";

import { useMutation, useQuery, useQueryClient } from "@tanstack/react-query";
import { signOut } from "next-auth/react";
import { useEffect, useState } from "react";
import { useTRPC } from "@/trpc/react";
import { ErrorText } from "@/components/ui";

export default function SettingsPage() {
  const trpc = useTRPC();
  const qc = useQueryClient();
  const me = useQuery(trpc.account.me.queryOptions());
  const save = useMutation(trpc.account.updateSettings.mutationOptions({ onSuccess: () => (qc.invalidateQueries(), setSaved(true)) }));
  const del = useMutation(trpc.account.deleteAccount.mutationOptions({ onSuccess: () => signOut({ callbackUrl: "/login" }) }));
  const [saved, setSaved] = useState(false);
  const [perm, setPerm] = useState<string>("default");

  useEffect(() => {
    if (typeof Notification !== "undefined") setPerm(Notification.permission);
  }, []);

  async function exportData() {
    const data = await qc.fetchQuery(trpc.account.exportData.queryOptions());
    const blob = new Blob([JSON.stringify(data, null, 2)], { type: "application/json" });
    const a = document.createElement("a");
    a.href = URL.createObjectURL(blob);
    a.download = `lernzeit-export-${new Date().toISOString().slice(0, 10)}.json`;
    a.click();
    URL.revokeObjectURL(a.href);
  }

  if (!me.data) return <div className="muted">Lade …</div>;

  return (
    <div className="space-y-6">
      <h1 className="h1">Einstellungen</h1>
      <div className="grid gap-6 lg:grid-cols-2">
        <form
          className="card space-y-4"
          onSubmit={(e) => {
            e.preventDefault();
            setSaved(false);
            const f = new FormData(e.currentTarget);
            save.mutate({ name: String(f.get("name")), reminderEmail: f.get("reminderEmail") === "on", inactivityDays: Number(f.get("inactivityDays")) });
          }}
        >
          <h2 className="h2">Profil und Erinnerungen</h2>
          <div>
            <label className="label">Name</label>
            <input name="name" className="input" defaultValue={me.data.name} required minLength={2} />
          </div>
          <div>
            <label className="label">E-Mail-Adresse</label>
            <input className="input bg-slate-50" value={me.data.email} disabled />
          </div>
          <label className="flex items-center gap-2 text-sm">
            <input type="checkbox" name="reminderEmail" defaultChecked={me.data.reminderEmail} /> Tägliche E-Mail mit geplanten Lernblöcken
          </label>
          <div>
            <label className="label">Hinweis bei Inaktivität nach … Tagen ohne Lernzeit</label>
            <input name="inactivityDays" type="number" min={1} max={30} className="input w-28" defaultValue={me.data.inactivityDays} />
          </div>
          <div className="flex items-center gap-3">
            <button className="btn" disabled={save.isPending}>Speichern</button>
            {saved && <span className="text-sm text-green-700">Gespeichert ✔</span>}
          </div>
          <ErrorText error={save.error} />
          <div className="border-t border-slate-100 pt-4 text-sm">
            <div className="font-medium">Browser-Benachrichtigungen</div>
            <p className="muted mb-2">Zeigt Erinnerungen an Lernblöcke auch an, wenn der Tab im Hintergrund ist.</p>
            {perm === "granted" ? (
              <span className="text-green-700">Aktiviert ✔</span>
            ) : (
              <button type="button" className="btn-secondary" onClick={async () => setPerm(await Notification.requestPermission())}>Aktivieren</button>
            )}
          </div>
        </form>

        <div className="card space-y-4">
          <h2 className="h2">Deine Daten</h2>
          <p className="muted">Lernzeitdaten sind personenbezogen. Du kannst sie jederzeit exportieren oder dein Konto mit allen Daten löschen.</p>
          <button className="btn-secondary" onClick={exportData}>Alle Daten exportieren (JSON)</button>
          <form
            className="space-y-2 border-t border-slate-100 pt-4"
            onSubmit={(e) => {
              e.preventDefault();
              if (!confirm("Konto und alle Daten endgültig löschen?")) return;
              del.mutate({ password: String(new FormData(e.currentTarget).get("password")) });
            }}
          >
            <label className="label">Konto löschen – zur Bestätigung Passwort eingeben</label>
            <input name="password" type="password" className="input" required />
            <button className="rounded-lg bg-red-600 px-3.5 py-2 text-sm font-semibold text-white hover:bg-red-700">Konto endgültig löschen</button>
            <ErrorText error={del.error} />
          </form>
        </div>
      </div>
    </div>
  );
}
