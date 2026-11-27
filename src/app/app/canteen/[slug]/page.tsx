"use client";

import { use, useEffect, useRef, useState } from "react";
import Link from "next/link";
import { motion, useScroll, useTransform } from "motion/react";
import { ArrowLeft, Clock, Heart, PauseCircle, Plus, Star } from "lucide-react";
import { ItemCard, useCustomer } from "@/components/customer";
import { DishFan } from "@/components/DishFan";
import { FilmGrain, Letterbox, LetterReveal, Vignette, hd } from "@/components/motion";
import { Empty, ErrorNote, Spinner } from "@/components/ui";
import { hhmm12, useData } from "@/lib/client";

export default function CanteenPage({ params }: { params: Promise<{ slug: string }> }) {
  const { slug } = use(params);
  const { setFavourites, favourites, toggleFavourite, quickAdd } = useCustomer();
  const { data, error } = useData(`/api/customer/canteens/${slug}`, "customer");
  const [vegOnly, setVegOnly] = useState(false);
  const [activeCat, setActiveCat] = useState<string | null>(null);
  const chips = useRef<HTMLDivElement>(null);
  // The banner drifts and zooms a little as the menu scrolls over it.
  const { scrollY } = useScroll();
  const bannerY = useTransform(scrollY, [0, 400], [0, 90]);
  const bannerScale = useTransform(scrollY, [0, 400], [1.08, 1.25]);
  const titleY = useTransform(scrollY, [0, 400], [0, -40]);
  const titleFade = useTransform(scrollY, [0, 260], [1, 0.2]);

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
  // The canteen's best sellers, for its own "Pick a dish" fan.
  const signature = items.filter((i: any) => !i.soldOut).sort((a: any, b: any) => b.soldCount - a.soldCount).slice(0, 6);

  return (
    <div className="px-4">
      {/* The opening shot: letterbox bars part, the photo drifts, the name drops in letter by letter. */}
      <div className="relative h-[46vh] min-h-[300px] max-h-[460px] overflow-hidden rounded-3xl bg-[#05070d]">
        <motion.div className="absolute inset-0" style={{ y: bannerY, scale: bannerScale }}>
          <img src={hd(canteen.image)} alt="" className="h-full w-full animate-kenburns object-cover" />
        </motion.div>
        <div className="absolute inset-0 bg-gradient-to-t from-[#05070d] via-[#05070d]/45 to-[#05070d]/10" />
        <Vignette />
        <FilmGrain />
        <Letterbox delay={0.1} rest="7%" />
        <Link href="/app" aria-label="Back to canteens" className="absolute top-[11%] left-3 z-30 grid h-10 w-10 place-items-center rounded-full bg-white/95"><ArrowLeft className="h-5 w-5 text-navy-900" aria-hidden /></Link>
        <motion.div style={{ y: titleY, opacity: titleFade }} className="absolute inset-x-5 bottom-[11%] z-10 text-white">
          <motion.p initial={{ opacity: 0, x: -14 }} animate={{ opacity: 1, x: 0 }} transition={{ delay: 0.9 }} className="flex items-center gap-2 text-[11px] font-semibold tracking-[0.3em] text-brand-400 uppercase">
            <span className="h-px w-6 bg-current" aria-hidden />Now serving
          </motion.p>
          <h1 className="mt-1 font-display text-[clamp(3rem,13vw,5.5rem)] leading-[0.9] tracking-wide uppercase" style={{ perspective: 600 }}>
            <LetterReveal text={canteen.name} delay={0.7} />
          </h1>
          <motion.div initial={{ opacity: 0, y: 10 }} animate={{ opacity: 1, y: 0 }} transition={{ delay: 1.2 }}>
            <p className="mt-1 text-sm text-white/90">{canteen.tagline}</p>
            <div className="mt-1.5 flex flex-wrap items-center gap-x-3 text-xs text-white/85">
              <span className="inline-flex items-center gap-1"><Clock className="h-3 w-3" aria-hidden />~{canteen.prepMinutes} min</span>
              <span>{hhmm12(canteen.openTime)}–{hhmm12(canteen.closeTime)}</span>
              {canteen.rating && <span className="inline-flex items-center gap-1"><Star className="h-3 w-3 fill-brand-400 text-brand-400" aria-hidden />{canteen.rating}</span>}
            </div>
          </motion.div>
        </motion.div>
      </div>

      {canteen.state !== "open" && (
        <p role="status" className="mt-3 flex items-start gap-2 rounded-xl bg-amber-100 px-3 py-2.5 text-sm text-amber-900">
          <PauseCircle className="mt-0.5 h-4 w-4 shrink-0" aria-hidden />
          {canteen.state === "paused" ? "The kitchen is catching up and has paused new orders for a few minutes. You can browse and add to your cart." : `${canteen.name} is closed right now. It opens at ${hhmm12(canteen.openTime)}.`}
        </p>
      )}

      {signature.length >= 3 && (
        <motion.section initial={{ opacity: 0, y: 24 }} animate={{ opacity: 1, y: 0 }} transition={{ delay: 0.5 }} className="mt-6" aria-label={`${canteen.name} signature dishes`}>
          <div className="mb-1 flex items-end justify-between gap-3">
            <h2 className="flex items-center gap-2 font-bold text-navy-900"><span className="h-4 w-1 rounded-full bg-brand-500" aria-hidden />Signature dishes</h2>
            <p className="text-xs text-slate-500">Swipe, tilt, tap +</p>
          </div>
          <DishFan
            size="md"
            label={`${canteen.name} signature dishes`}
            items={signature}
            action={(d, focusable) => {
              const item = items.find((x: any) => x.id === d.id);
              return (
                <motion.button whileTap={{ scale: 0.85 }} type="button" tabIndex={focusable ? 0 : -1} aria-label={`Add ${d.name} to cart`}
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
        </motion.section>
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
