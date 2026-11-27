"use client";

import { use, useEffect, useRef, useState } from "react";
import Link from "next/link";
import { motion, useScroll, useTransform } from "motion/react";
import { ArrowLeft, Clock, PauseCircle, Star } from "lucide-react";
import { ItemCard, useCustomer } from "@/components/customer";
import { Empty, ErrorNote, Spinner } from "@/components/ui";
import { hhmm12, useData } from "@/lib/client";

export default function CanteenPage({ params }: { params: Promise<{ slug: string }> }) {
  const { slug } = use(params);
  const { setFavourites } = useCustomer();
  const { data, error } = useData(`/api/customer/canteens/${slug}`, "customer");
  const [vegOnly, setVegOnly] = useState(false);
  const [activeCat, setActiveCat] = useState<string | null>(null);
  const chips = useRef<HTMLDivElement>(null);
  // The banner drifts and zooms a little as the menu scrolls over it.
  const { scrollY } = useScroll();
  const bannerY = useTransform(scrollY, [0, 300], [0, 60]);
  const bannerScale = useTransform(scrollY, [0, 300], [1.05, 1.18]);

  useEffect(() => {
    if (data) setFavourites(data.favourites);
  }, [data, setFavourites]);

  // The category chip follows whichever section is being read.
  useEffect(() => {
    if (!data) return;
    const seen = new Map<string, boolean>();
    const io = new IntersectionObserver((entries) => {
      for (const e of entries) seen.set(e.target.id.replace("cat-", ""), e.isIntersecting);
      const first = data.categories.find((c: any) => seen.get(c.id));
      if (first) setActiveCat(first.id);
    }, { rootMargin: "-140px 0px -55% 0px" });
    document.querySelectorAll("[id^=cat-]").forEach((el) => io.observe(el));
    return () => io.disconnect();
  }, [data, vegOnly]);

  useEffect(() => {
    // Scroll only the chip row, never the page.
    const row = chips.current;
    const chip = row?.querySelector<HTMLElement>(`[data-cat="${activeCat}"]`);
    if (row && chip) row.scrollTo({ left: chip.offsetLeft - row.clientWidth / 2 + chip.clientWidth / 2, behavior: "smooth" });
  }, [activeCat]);

  if (error && !data) return <div className="p-4"><ErrorNote>{error}</ErrorNote><Link href="/app" className="mt-3 inline-block text-sm font-semibold text-brand-700">Back to canteens</Link></div>;
  if (!data) return <Spinner label="Loading the menu" />;
  const { canteen, categories, items } = data;
  const shown = items.filter((i: any) => !vegOnly || i.isVeg);

  return (
    <div className="px-4">
      <motion.div initial={{ opacity: 0, scale: 0.97 }} animate={{ opacity: 1, scale: 1 }} className="relative h-44 overflow-hidden rounded-3xl">
        <motion.img src={canteen.image.replace(/^\/food\/([^/]+)\.(jpg|png)$/, "/food/hd/$1.jpg")} alt="" style={{ y: bannerY, scale: bannerScale }} className="h-full w-full object-cover" />
        <div className="absolute inset-0 bg-gradient-to-t from-navy-950/90 via-navy-950/40 to-transparent" />
        <Link href="/app" aria-label="Back to canteens" className="absolute top-3 left-3 grid h-10 w-10 place-items-center rounded-full bg-white/95"><ArrowLeft className="h-5 w-5 text-navy-900" aria-hidden /></Link>
        <motion.div initial={{ opacity: 0, y: 14 }} animate={{ opacity: 1, y: 0 }} transition={{ delay: 0.15 }} className="absolute inset-x-4 bottom-3 text-white">
          <h1 className="font-display text-4xl tracking-wide uppercase">{canteen.name}</h1>
          <p className="text-sm text-white/90">{canteen.tagline}</p>
          <div className="mt-1 flex flex-wrap items-center gap-x-3 text-xs text-white/90">
            <span className="inline-flex items-center gap-1"><Clock className="h-3 w-3" aria-hidden />~{canteen.prepMinutes} min</span>
            <span>{hhmm12(canteen.openTime)}–{hhmm12(canteen.closeTime)}</span>
            {canteen.rating && <span className="inline-flex items-center gap-1"><Star className="h-3 w-3 fill-brand-400 text-brand-400" aria-hidden />{canteen.rating}</span>}
          </div>
        </motion.div>
      </motion.div>

      {canteen.state !== "open" && (
        <p role="status" className="mt-3 flex items-start gap-2 rounded-xl bg-amber-100 px-3 py-2.5 text-sm text-amber-900">
          <PauseCircle className="mt-0.5 h-4 w-4 shrink-0" aria-hidden />
          {canteen.state === "paused" ? "The kitchen is catching up and has paused new orders for a few minutes. You can browse and add to your cart." : `${canteen.name} is closed right now. It opens at ${hhmm12(canteen.openTime)}.`}
        </p>
      )}

      <div className="sticky top-[68px] z-20 -mx-4 mt-3 flex items-center gap-2 bg-canvas/95 px-4 py-2 backdrop-blur">
        <div ref={chips} className="no-scrollbar flex flex-1 gap-2 overflow-x-auto">
          {categories.map((c: any) => {
            const on = activeCat === c.id;
            return (
              <a key={c.id} data-cat={c.id} href={`#cat-${c.id}`} aria-current={on ? "true" : undefined} className={`relative flex h-9 shrink-0 items-center rounded-full border px-3.5 text-sm font-medium transition-colors ${on ? "border-navy-900 text-white" : "border-slate-200 bg-white text-slate-700"}`}>
                {on && <motion.span layoutId="menu-chip" className="absolute inset-0 rounded-full bg-navy-900" transition={{ type: "spring", stiffness: 400, damping: 32 }} />}
                <span className="relative">{c.name}</span>
              </a>
            );
          })}
        </div>
        <button type="button" aria-pressed={vegOnly} onClick={() => setVegOnly(!vegOnly)} className={`h-9 shrink-0 rounded-full border px-3 text-sm font-semibold ${vegOnly ? "border-green-700 bg-green-700 text-white" : "border-slate-200 bg-white text-green-800"}`}>Veg</button>
      </div>

      <div className="mt-2 space-y-6">
        {categories.map((c: any) => {
          const list = shown.filter((i: any) => i.categoryId === c.id);
          if (!list.length) return null;
          return (
            <section key={c.id} id={`cat-${c.id}`} className="scroll-mt-32">
              <motion.h2 initial={{ opacity: 0, x: -16 }} whileInView={{ opacity: 1, x: 0 }} viewport={{ once: true }} className="mb-3 flex items-center gap-2 font-bold text-navy-900"><span className="h-4 w-1 rounded-full bg-brand-500" aria-hidden />{c.name}</motion.h2>
              <div className="grid gap-3 md:grid-cols-2">{list.map((i: any) => <ItemCard key={i.id} item={i} />)}</div>
            </section>
          );
        })}
        {!shown.length && <Empty title="Nothing on the menu right now" body="Check back soon." />}
      </div>
    </div>
  );
}
