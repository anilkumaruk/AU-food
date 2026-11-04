"use client";

import { useState } from "react";
import { BarChart3, ChefHat, GraduationCap, LayoutDashboard, Monitor, ScanLine, ShieldCheck, UserRound } from "lucide-react";

/** Opens each role in its own tab. Sessions are per-surface, so they can all run at once. */
export function Launcher({ canteens }: { canteens: { slug: string; name: string }[] }) {
  const [slug, setSlug] = useState(canteens[0]?.slug ?? "");
  const name = canteens.find((c) => c.slug === slug)?.name;
  const customers = [
    { href: "/api/auth/demo?as=student", title: "Student app", body: "Browse, order, pay and track", icon: GraduationCap },
    { href: "/api/auth/demo?as=faculty", title: "Faculty app", body: "Same flow, faculty account", icon: UserRound },
    { href: "/api/auth/demo?as=super", title: "Super admin", body: "All canteens, fees, refunds, logs", icon: ShieldCheck },
  ];
  const staff = [
    { href: `/api/auth/demo?as=kitchen&canteen=${slug}`, title: "Kitchen display", body: "New, preparing, completed", icon: ChefHat },
    { href: `/api/auth/demo?as=counter&canteen=${slug}`, title: "Counter", body: "QR scan and handover", icon: ScanLine },
    { href: `/display/${slug}`, title: "Token TV", body: "Full-screen public board", icon: Monitor },
    { href: `/api/auth/demo?as=admin&canteen=${slug}`, title: "Canteen admin", body: "Orders, menu, prices", icon: LayoutDashboard },
  ];
  return (
    <section className="mx-auto max-w-6xl px-4 py-8 sm:px-6">
      <h2 className="text-2xl font-extrabold tracking-tight text-navy-900">Open the live demo</h2>
      <p className="mt-1 text-sm text-slate-600">Each screen opens in a new tab, already signed in. Place them side by side and watch one order move across all of them.</p>

      <h3 className="mt-6 mb-3 text-sm font-bold text-slate-700">Customers and platform</h3>
      <div className="grid gap-3 sm:grid-cols-3">{customers.map((c) => <Tile key={c.title} {...c} />)}</div>

      <div className="mt-6 mb-3 flex flex-wrap items-center gap-2">
        <h3 className="mr-1 text-sm font-bold text-slate-700">Canteen screens for</h3>
        <div role="group" aria-label="Choose a canteen" className="flex flex-wrap gap-1.5">
          {canteens.map((c) => (
            <button key={c.slug} type="button" aria-pressed={slug === c.slug} onClick={() => setSlug(c.slug)} className={`min-h-9 rounded-full border px-3 text-sm font-medium transition ${slug === c.slug ? "border-navy-900 bg-navy-900 text-white" : "border-slate-300 bg-white text-slate-700 hover:bg-slate-50"}`}>{c.name}</button>
          ))}
        </div>
      </div>
      <div className="grid gap-3 sm:grid-cols-2 lg:grid-cols-4">{staff.map((c) => <Tile key={c.title} {...c} sub={name} />)}</div>

      <div className="mt-8 flex items-start gap-3 rounded-2xl border border-slate-200 bg-white p-4 text-sm text-slate-600">
        <BarChart3 className="mt-0.5 h-5 w-5 shrink-0 text-brand-700" aria-hidden />
        <p>Sales history and customers are sample data. The orders, payments, QR pickups and live updates you trigger here all run on the real backend. Paytm is simulated, with a pretend UPI app, so no money moves.</p>
      </div>
    </section>
  );
}

function Tile({ href, title, body, icon: Icon, sub }: { href: string; title: string; body: string; icon: any; sub?: string }) {
  return (
    <a href={href} target="_blank" rel="noopener" className="group flex items-start gap-3 rounded-2xl border border-slate-200/80 bg-white p-4 transition hover:-translate-y-0.5 hover:shadow-md">
      <span className="grid h-11 w-11 shrink-0 place-items-center rounded-xl bg-navy-900 text-white transition group-hover:bg-brand-500 group-hover:text-navy-950"><Icon className="h-5 w-5" aria-hidden /></span>
      <span className="min-w-0"><span className="block font-bold text-navy-900">{title}</span><span className="block text-sm text-slate-600">{body}</span>{sub && <span className="mt-0.5 block text-xs font-medium text-slate-500">{sub}</span>}</span>
    </a>
  );
}
