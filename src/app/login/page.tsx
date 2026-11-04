"use client";

import { Suspense, useState } from "react";
import Link from "next/link";
import { useRouter, useSearchParams } from "next/navigation";
import { Button, Card, ErrorNote, Field, Logo, inputClass } from "@/components/ui";
import { api } from "@/lib/client";

const DEMO_HINT: Record<string, string> = {
  customer: "student@alliance.edu.in",
  admin: "aromos.admin@aufood.demo",
  kitchen: "aromos.kitchen@aufood.demo",
  counter: "aromos.counter@aufood.demo",
  super: "super@aufood.demo",
};

function LoginForm() {
  const router = useRouter();
  const surface = useSearchParams().get("surface") ?? "customer";
  const [mode, setMode] = useState<"login" | "register">("login");
  const [name, setName] = useState("");
  const [email, setEmail] = useState("");
  const [password, setPassword] = useState("");
  const [error, setError] = useState<string | null>(null);
  const [busy, setBusy] = useState(false);

  const submit = async (e: React.FormEvent) => {
    e.preventDefault();
    setBusy(true);
    setError(null);
    try {
      const body = mode === "login" ? { email, password } : { name, email, password };
      const { home } = await api(`/api/auth/${mode}`, { body });
      router.replace(home);
    } catch (err) {
      setError((err as Error).message);
      setBusy(false);
    }
  };

  return (
    <main className="grid min-h-dvh place-items-center bg-navy-900 p-4">
      <div className="w-full max-w-sm">
        <div className="mb-6 text-center"><Logo dark size="lg" /><p className="mt-2 text-sm text-navy-200">Skip the queue at Alliance University</p></div>
        <Card className="p-6">
          <h1 className="text-xl font-extrabold text-navy-900">{mode === "login" ? "Sign in" : "Create your account"}</h1>
          <form onSubmit={submit} className="mt-4 space-y-3">
            {mode === "register" && <Field label="Full name"><input required autoComplete="name" value={name} onChange={(e) => setName(e.target.value)} className={inputClass} /></Field>}
            <Field label="Email"><input required type="email" autoComplete="email" inputMode="email" value={email} onChange={(e) => setEmail(e.target.value)} placeholder={mode === "register" ? "you@alliance.edu.in" : undefined} className={inputClass} /></Field>
            <Field label="Password" hint={mode === "register" ? "At least 8 characters" : undefined}><input required type="password" autoComplete={mode === "login" ? "current-password" : "new-password"} value={password} onChange={(e) => setPassword(e.target.value)} className={inputClass} /></Field>
            {error && <ErrorNote>{error}</ErrorNote>}
            <Button type="submit" size="lg" className="w-full" loading={busy}>{mode === "login" ? "Sign in" : "Create account"}</Button>
          </form>
          {surface === "customer" && (
            <button type="button" className="mt-3 min-h-10 w-full text-sm font-semibold text-brand-700" onClick={() => { setMode(mode === "login" ? "register" : "login"); setError(null); }}>
              {mode === "login" ? "New here? Create an account" : "Already registered? Sign in"}
            </button>
          )}
          {mode === "login" && (
            <div className="mt-3 rounded-xl bg-slate-50 p-3 text-xs text-slate-600">
              <p className="font-semibold text-slate-700">Demo account</p>
              <p className="mt-0.5 break-all">{DEMO_HINT[surface] ?? DEMO_HINT.customer} · demo1234</p>
              <button type="button" className="mt-1 font-semibold text-brand-700 underline" onClick={() => { setEmail(DEMO_HINT[surface] ?? DEMO_HINT.customer); setPassword("demo1234"); }}>Fill in for me</button>
            </div>
          )}
        </Card>
        <p className="mt-4 text-center"><Link href="/" className="text-sm font-medium text-navy-100 underline-offset-2 hover:underline">All demo screens</Link></p>
      </div>
    </main>
  );
}

export default function LoginPage() {
  return <Suspense><LoginForm /></Suspense>;
}
