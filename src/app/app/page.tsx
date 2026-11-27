"use client";

import { useEffect, useMemo, useState } from "react";
import Link from "next/link";
import { motion } from "motion/react";
import { ChevronRight, Clock, Heart, Plus, Search, Star, UtensilsCrossed } from "lucide-react";
import { ItemCard, useCustomer } from "@/components/customer";
import { DishFan } from "@/components/DishFan";
import { Empty, ErrorNote, Spinner, StatusBadge } from "@/components/ui";
import { clock, hhmm12, inr, useData } from "@/lib/client";

const STATE_LABEL: Record<string, { text: string; className: string }> = {
  open: { text: "Open", className: "bg-green-100 text-green-900" },
  closed: { text: "Closed", className: "bg-slate-200 text-slate-700" },
  paused: { text: "Busy, paused", className: "bg-amber-100 text-amber-900" },
  suspended: { text: "Unavailable", className: "bg-slate-200 text-slate-700" },
};

export default function HomePage() {
  const { me, setFavourites, favourites, toggleFavourite, quickAdd } = useCustomer();
  const { data, error } = useData("/api/customer/home", "customer");
  const [query, setQuery] = useState("");
  const [category, setCategory] = useState<string | null>(null);

  useEffect(() => {
    if (data) setFavourites(data.favourites);
  }, [data, setFavourites]);

  const byId = useMemo(() => new Map<string, any>((data?.items ?? []).map((i: any) => [i.id, i])), [data]);
  const results = useMemo(() => {
    if (!data || (!query.trim() && !category)) return null;
    const q = query.trim().toLowerCase();
    return data.items.filter((i: any) => (!category || i.category === category) && (!q || i.name.toLowerCase().includes(q) || i.description.toLowerCase().includes(q) || i.canteenName.toLowerCase().includes(q)));
  }, [data, query, category]);

  if (error && !data) return <div className="p-4"><ErrorNote>{error}</ErrorNote></div>;
  if (!data) return <Spinner label="Finding what's cooking" />;

  const firstName = me?.name?.replace(/^Dr\.\s*/, "").split(" ")[0];

  return (
    <div className="space-y-6 px-4 pt-1">
      <section>
        <h1 className="text-2xl font-extrabold tracking-tight text-navy-900">Hi{firstName ? ` ${firstName}` : ""}, what&apos;s for today?</h1>
        <p className="mt-0.5 text-sm text-slate-600">Order now, skip the line, pick up when it&apos;s ready.</p>
        <div className="relative mt-3">
          <Search className="absolute top-1/2 left-3.5 h-5 w-5 -translate-y-1/2 text-slate-400" aria-hidden />
          <input type="search" aria-label="Search food" value={query} onChange={(e) => setQuery(e.target.value)} placeholder="Search dosa, biryani, coffee…" className="h-12 w-full rounded-2xl border border-slate-200 bg-white pr-4 pl-11 text-base outline-none focus:border-navy-700 focus:ring-2 focus:ring-navy-100" />
        </div>
        <div className="no-scrollbar -mx-4 mt-3 flex gap-2 overflow-x-auto px-4 pb-1" role="group" aria-label="Food categories">
          {data.categories.map((c: string) => (
            <button key={c} type="button" aria-pressed={category === c} onClick={() => setCategory(category === c ? null : c)} className={`h-9 shrink-0 rounded-full border px-3.5 text-sm font-medium transition ${category === c ? "border-navy-900 bg-navy-900 text-white" : "border-slate-200 bg-white text-slate-700"}`}>{c}</button>
          ))}
        </div>
      </section>

      {results ? (
        <section aria-live="polite">
          <h2 className="mb-3 font-bold text-navy-900">{results.length} result{results.length === 1 ? "" : "s"}</h2>
          {results.length ? <div className="grid gap-3 md:grid-cols-2">{results.map((i: any) => <ItemCard key={i.id} item={i} showCanteen />)}</div> : <Empty icon={<UtensilsCrossed className="h-10 w-10" />} title="Nothing matches that" body="Try another dish or clear the filter." />}
        </section>
      ) : (
        <>
          {data.activeOrders.length > 0 && (
            <section aria-label="Current orders" className="space-y-2">
              {data.activeOrders.map((o: any) => (
                <Link key={o.id} href={`/app/order/${o.id}`} className={`block animate-rise rounded-2xl p-4 text-white shadow-md ${o.status === "ready" ? "bg-green-800" : "bg-navy-900"}`}>
                  <div className="flex items-center justify-between gap-3">
                    <div className="min-w-0">
                      <p className="text-xs font-medium opacity-80">{o.status === "ready" ? `Ready at ${o.canteen?.name}!` : `${o.canteen?.name} · pickup around ${clock(o.pickupAt)}`}</p>
                      <p className="mt-0.5 text-2xl font-extrabold tracking-tight">Token {o.token}</p>
                    </div>
                    <div className="flex shrink-0 items-center gap-1"><StatusBadge status={o.status} /><ChevronRight className="h-5 w-5" aria-hidden /></div>
                  </div>
                </Link>
              ))}
            </section>
          )}

          <section>
            <h2 className="mb-3 font-bold text-navy-900">Choose a canteen</h2>
            <div className="no-scrollbar -mx-4 flex snap-x gap-3 overflow-x-auto px-4 pb-1 md:mx-0 md:grid md:grid-cols-2 md:overflow-visible md:px-0">
              {data.canteens.map((c: any, i: number) => {
                const st = STATE_LABEL[c.state];
                return (
                  <motion.div key={c.id} initial={{ opacity: 0, y: 20 }} animate={{ opacity: 1, y: 0 }} transition={{ delay: i * 0.07, type: "spring", stiffness: 220, damping: 24 }} whileHover={{ y: -5 }} className="w-64 shrink-0 snap-start md:w-auto">
                  <Link href={`/app/canteen/${c.slug}`} className="group block overflow-hidden rounded-2xl border border-slate-200/80 bg-white transition hover:shadow-[0_18px_34px_-18px_rgb(249_115_22/0.6)]">
                    <div className="relative h-28 overflow-hidden">
                      <img src={c.image.replace(/^\/food\/([^/]+)\.(jpg|png)$/, "/food/hd/$1.jpg")} alt="" className={`h-full w-full object-cover transition duration-700 group-hover:scale-110 ${c.state === "open" ? "" : "grayscale"}`} />
                      <span className={`absolute top-2 left-2 rounded-full px-2.5 py-1 text-xs font-semibold ${st.className}`}>{st.text}</span>
                      {c.rating && <span className="absolute top-2 right-2 inline-flex items-center gap-1 rounded-full bg-white/95 px-2 py-1 text-xs font-semibold text-navy-900"><Star className="h-3 w-3 fill-brand-500 text-brand-500" aria-hidden />{c.rating}</span>}
                    </div>
                    <div className="p-3">
                      <h3 className="font-bold text-navy-900">{c.name}</h3>
                      <p className="truncate text-xs text-slate-500">{c.tagline}</p>
                      <div className="mt-2 flex flex-wrap items-center gap-x-3 gap-y-0.5 text-xs text-slate-600">
                        <span className="inline-flex items-center gap-1"><Clock className="h-3 w-3" aria-hidden />~{c.prepMinutes} min</span>
                        <span>{c.availableItems} items</span>
                        <span>{hhmm12(c.openTime)}–{hhmm12(c.closeTime)}</span>
                      </div>
                    </div>
                  </Link>
                  </motion.div>
                );
              })}
            </div>
          </section>

          <section>
            <div className="mb-1 flex items-end justify-between gap-3">
              <h2 className="font-bold text-navy-900">Popular on campus</h2>
              <p className="text-xs text-slate-500">Swipe, tilt, tap +</p>
            </div>
            <DishFan
              size="md"
              label="Popular on campus"
              items={data.popular.slice(0, 8).map((id: string) => byId.get(id)).filter(Boolean)}
              action={(d, focusable) => {
                const item = byId.get(d.id);
                return (
                  <motion.button whileTap={{ scale: 0.85 }} type="button" tabIndex={focusable ? 0 : -1} aria-label={`Add ${d.name} to cart`} disabled={item?.soldOut}
                    onClick={(e) => item && quickAdd(item, e.currentTarget.closest("[data-fan-card]")?.querySelector("img"))}
                    className="grid h-11 w-11 place-items-center rounded-full bg-navy-950 text-white shadow-lg ring-4 ring-white/30">
                    <Plus className="h-5 w-5" aria-hidden />
                  </motion.button>
                );
              }}
              corner={(d, focusable) => {
                const fav = favourites.includes(d.id);
                return (
                  <motion.button whileTap={{ scale: 0.8 }} type="button" tabIndex={focusable ? 0 : -1} aria-pressed={fav} aria-label={fav ? `Remove ${d.name} from favourites` : `Add ${d.name} to favourites`} onClick={() => toggleFavourite(d.id)} className="grid h-9 w-9 place-items-center rounded-full bg-white/95 shadow">
                    <Heart className={`h-4 w-4 ${fav ? "fill-brand-500 text-brand-500" : "text-slate-500"}`} aria-hidden />
                  </motion.button>
                );
              }}
            />
          </section>
          <ItemRow title="Recommended for you" ids={data.recommended.slice(0, 4)} byId={byId} />
          <ItemRow title="Your favourites" ids={data.favourites.slice(0, 2)} byId={byId} link={{ href: "/app/favourites", label: "See all" }} />

          {data.recentOrders.length > 0 && (
            <section>
              <div className="mb-3 flex items-center justify-between"><h2 className="font-bold text-navy-900">Previous orders</h2><Link href="/app/orders" className="text-sm font-semibold text-brand-700">See all</Link></div>
              <div className="divide-y divide-slate-100 rounded-2xl border border-slate-200/80 bg-white">
                {data.recentOrders.slice(0, 3).map((o: any) => (
                  <Link key={o.id} href={`/app/order/${o.id}`} className="flex items-center justify-between gap-3 p-3">
                    <div className="min-w-0"><p className="truncate text-sm font-semibold text-navy-900">{o.lines.map((l: any) => l.name).join(", ")}</p><p className="text-xs text-slate-500">{o.canteen?.name} · {inr(o.total)}</p></div>
                    <ChevronRight className="h-4 w-4 shrink-0 text-slate-400" aria-hidden />
                  </Link>
                ))}
              </div>
            </section>
          )}
        </>
      )}
    </div>
  );
}

function ItemRow({ title, ids, byId, link }: { title: string; ids: string[]; byId: Map<string, any>; link?: { href: string; label: string } }) {
  const items = ids.map((id) => byId.get(id)).filter(Boolean);
  if (!items.length) return null;
  return (
    <section>
      <div className="mb-3 flex items-center justify-between">
        <h2 className="font-bold text-navy-900">{title}</h2>
        {link && <Link href={link.href} className="text-sm font-semibold text-brand-700">{link.label}</Link>}
      </div>
      <div className="grid gap-3 md:grid-cols-2">{items.map((i) => <ItemCard key={i.id} item={i} showCanteen />)}</div>
    </section>
  );
}
