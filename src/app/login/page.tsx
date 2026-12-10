"use client";

import Link from "next/link";
import { signIn } from "next-auth/react";
import { useRouter, useSearchParams } from "next/navigation";
import { Suspense, useState } from "react";
import { AuthShell } from "@/components/AuthShell";

function LoginForm() {
  const router = useRouter();
  const params = useSearchParams();
  const [error, setError] = useState<string | null>(null);
  const [pending, setPending] = useState(false);

  async function onSubmit(e: React.FormEvent<HTMLFormElement>) {
    e.preventDefault();
    setPending(true);
    setError(null);
    const form = new FormData(e.currentTarget);
    const res = await signIn("credentials", {
      email: String(form.get("email")),
      password: String(form.get("password")),
      redirect: false,
    });
    setPending(false);
    if (!res || res.error) return setError("E-Mail-Adresse oder Passwort ist falsch.");
    router.replace(params.get("callbackUrl") ?? "/");
    router.refresh();
  }

  return (
    <form onSubmit={onSubmit} className="space-y-4">
      {params.get("registered") && <p className="rounded-lg bg-green-50 p-2 text-sm text-green-800">Konto angelegt. Du kannst dich jetzt anmelden.</p>}
      <div>
        <label className="label" htmlFor="email">E-Mail-Adresse</label>
        <input id="email" name="email" type="email" autoComplete="email" required className="input" />
      </div>
      <div>
        <label className="label" htmlFor="password">Passwort</label>
        <input id="password" name="password" type="password" autoComplete="current-password" required className="input" />
      </div>
      {error && <p className="text-sm text-red-600">{error}</p>}
      <button className="btn w-full" disabled={pending}>{pending ? "Anmelden …" : "Anmelden"}</button>
      <p className="text-center text-sm text-slate-500">
        Noch kein Konto? <Link href="/register" className="font-medium text-brand-600 hover:underline">Registrieren</Link>
      </p>
    </form>
  );
}

export default function LoginPage() {
  return (
    <AuthShell title="Anmelden">
      <Suspense>
        <LoginForm />
      </Suspense>
    </AuthShell>
  );
}
