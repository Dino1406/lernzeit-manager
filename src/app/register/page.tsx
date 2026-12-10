"use client";

import Link from "next/link";
import { useRouter } from "next/navigation";
import { useMutation } from "@tanstack/react-query";
import { AuthShell } from "@/components/AuthShell";
import { ErrorText } from "@/components/ui";
import { useTRPC } from "@/trpc/react";

export default function RegisterPage() {
  const trpc = useTRPC();
  const router = useRouter();
  const register = useMutation(trpc.account.register.mutationOptions({ onSuccess: () => router.push("/login?registered=1") }));

  return (
    <AuthShell title="Konto anlegen">
      <form
        className="space-y-4"
        onSubmit={(e) => {
          e.preventDefault();
          const f = new FormData(e.currentTarget);
          register.mutate({ name: String(f.get("name")), email: String(f.get("email")), password: String(f.get("password")) });
        }}
      >
        <div>
          <label className="label" htmlFor="name">Name</label>
          <input id="name" name="name" required className="input" autoComplete="name" />
        </div>
        <div>
          <label className="label" htmlFor="email">Hochschul-E-Mail</label>
          <input id="email" name="email" type="email" required className="input" placeholder="vorname.nachname@iu-study.org" />
        </div>
        <div>
          <label className="label" htmlFor="password">Passwort (mind. 8 Zeichen)</label>
          <input id="password" name="password" type="password" minLength={8} required className="input" autoComplete="new-password" />
        </div>
        <ErrorText error={register.error} />
        <button className="btn w-full" disabled={register.isPending}>Registrieren</button>
        <p className="text-center text-sm text-slate-500">
          Schon registriert? <Link href="/login" className="font-medium text-brand-600 hover:underline">Anmelden</Link>
        </p>
      </form>
    </AuthShell>
  );
}
