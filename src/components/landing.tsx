"use client";

import { useEffect, useRef, useState } from "react";
import Link from "next/link";
import { AnimatePresence, motion, useMotionValueEvent, useScroll, useTransform } from "motion/react";
import { ArrowRight, ArrowUpRight, ChevronLeft, ChevronRight, Clock, Plus, QrCode, Smartphone, Timer } from "lucide-react";
import { DishFan, type FanDish } from "./DishFan";
import { FilmGrain, Letterbox, LetterReveal, Marquee, Reveal, RiseWords, TiltCard, Vignette, hd } from "./motion";
import { Logo, VegMark } from "./ui";

export interface LandingDish extends FanDish {
  slug: string;
  description: string;
  prepMinutes: number;
}
export interface LandingCanteen {
  slug: string;
  name: string;
  tagline: string;
  image: string;
  hours: string;
}

const HERO_IMAGES = ["/food/hd/masala-dosa.jpg", "/food/hd/biryani.jpg", "/food/hd/chole-bhature.jpg", "/food/hd/momos.jpg"];

// ------------------------------------------------------------------ navbar

export function LandingNav({ orderHref }: { orderHref: string }) {
  const { scrollY } = useScroll();
  const [solid, setSolid] = useState(false);
  useMotionValueEvent(scrollY, "change", (y) => setSolid(y > 80));
  const links = [["#canteens", "Canteens"], ["#dishes", "Dishes"], ["#specials", "Specials"], ["#how", "How it works"], ["#demo", "Live demo"]];
  return (
    <motion.header initial={{ y: -40, opacity: 0 }} animate={{ y: 0, opacity: 1 }} transition={{ duration: 0.7, ease: [0.2, 0.9, 0.2, 1] }} className="fixed inset-x-3 top-3 z-50 sm:inset-x-6">
      <nav aria-label="Main" className={`mx-auto flex max-w-6xl items-center justify-between gap-3 rounded-full border px-3 py-2 backdrop-blur-md transition-colors duration-300 ${solid ? "border-navy-900/10 bg-navy-950/85 shadow-lg" : "border-white/25 bg-navy-950/35"}`}>
        <a href="#top" className="pl-2" aria-label="AU Food, back to top"><Logo dark size="sm" /></a>
        <ul className="hidden items-center gap-1 lg:flex">
          {links.map(([href, label]) => (
            <li key={href}><a href={href} className="rounded-full px-3.5 py-2 text-sm font-medium text-white/85 transition hover:bg-white/10 hover:text-white">{label}</a></li>
          ))}
        </ul>
        <a href={orderHref} className="group flex items-center gap-2 rounded-full bg-brand-500 py-1.5 pr-1.5 pl-4 text-sm font-bold text-navy-950 transition hover:bg-brand-400">
          Order now <span className="grid h-8 w-8 place-items-center rounded-full bg-navy-950 text-white transition group-hover:rotate-[-45deg]"><ArrowRight className="h-4 w-4" aria-hidden /></span>
        </a>
      </nav>
    </motion.header>
  );
}

// ------------------------------------------------------------------ hero and ticker

export function LandingHero({ orderHref, canteens, qr }: { orderHref: string; canteens: LandingCanteen[]; qr: string | null }) {
  const [frame, setFrame] = useState(0);
  useEffect(() => {
    const t = setInterval(() => setFrame((f) => (f + 1) % HERO_IMAGES.length), 6000);
    return () => clearInterval(t);
  }, []);

  return (
    <section id="top" className="relative flex min-h-[640px] flex-col overflow-hidden bg-navy-950 text-white" style={{ height: "100svh" }}>
      <AnimatePresence initial={false}>
        <motion.img key={frame} src={HERO_IMAGES[frame]} alt="" aria-hidden className="absolute inset-0 h-full w-full animate-kenburns object-cover" initial={{ opacity: 0 }} animate={{ opacity: 1 }} exit={{ opacity: 0 }} transition={{ duration: 1.6 }} />
      </AnimatePresence>
      <div className="absolute inset-0 bg-gradient-to-r from-navy-950/95 via-navy-950/70 to-navy-950/20" />
      <div className="absolute inset-x-0 bottom-0 h-1/2 bg-gradient-to-t from-navy-950 to-transparent" />
      <Vignette strength={0.6} />
      <FilmGrain />
      {/* Opening titles: the bars part to reveal the hero, like the start of a film. */}
      <Letterbox delay={0.15} duration={1.3} />

      <div className="relative mx-auto flex w-full max-w-6xl flex-1 flex-col justify-end px-4 pt-28 pb-10 sm:px-6">
        <div className="grid items-end gap-8 lg:grid-cols-[2.2fr_1fr]">
          <div>
            <motion.p initial={{ opacity: 0, y: 12 }} animate={{ opacity: 1, y: 0 }} transition={{ delay: 0.2 }} className="inline-flex items-center gap-2 rounded-full border border-white/25 bg-white/10 px-3.5 py-1.5 text-xs font-semibold tracking-[0.14em] text-white/90 uppercase backdrop-blur">
              <span className="h-1.5 w-1.5 rounded-full bg-brand-400" aria-hidden />Alliance University · 5 canteens · Zero queue
            </motion.p>
            <h1 className="mt-5 text-[clamp(2.75rem,7vw,5.25rem)] leading-[0.95] font-extrabold tracking-tight">
              <RiseWords text="Skip the queue." delay={0.3} className="block" />
              <RiseWords text="Eat on time." delay={0.55} className="block text-brand-400" />
            </h1>
            <motion.p initial={{ opacity: 0, y: 14 }} animate={{ opacity: 1, y: 0 }} transition={{ delay: 0.9, duration: 0.6 }} className="mt-5 max-w-xl text-lg text-white/85">
              Order from any campus canteen on your phone, pay by UPI, and collect with a QR code the moment it&apos;s ready.
            </motion.p>
            <motion.div initial={{ opacity: 0, y: 14 }} animate={{ opacity: 1, y: 0 }} transition={{ delay: 1.05, duration: 0.6 }} className="mt-7 flex flex-wrap gap-3">
              <a href={orderHref} className="group flex items-center gap-3 rounded-full bg-brand-500 py-2 pr-2 pl-6 text-base font-bold text-navy-950 shadow-lg shadow-brand-500/25 transition hover:bg-brand-400">
                Order now <span className="grid h-10 w-10 place-items-center rounded-full bg-navy-950 text-white transition group-hover:rotate-45"><ArrowUpRight className="h-5 w-5" aria-hidden /></span>
              </a>
              <a href="#dishes" className="group flex items-center gap-3 rounded-full bg-white py-2 pr-2 pl-6 text-base font-bold text-navy-900 transition hover:bg-brand-50">
                See the menu <span className="grid h-10 w-10 place-items-center rounded-full bg-brand-100 text-brand-700 transition group-hover:rotate-45"><ArrowUpRight className="h-5 w-5" aria-hidden /></span>
              </a>
            </motion.div>
          </div>
          {qr && (
            <motion.div initial={{ opacity: 0, x: 30 }} animate={{ opacity: 1, x: 0 }} transition={{ delay: 1.2, duration: 0.7 }} className="flex items-center gap-4 justify-self-start rounded-3xl border border-white/20 bg-white/10 p-4 backdrop-blur-md lg:justify-self-end">
              <img src={qr} alt="QR code that opens the student app on your phone" className="h-28 w-28 rounded-xl bg-white p-1.5" />
              <div className="max-w-44"><p className="flex items-center gap-1.5 font-bold"><QrCode className="h-4 w-4 text-brand-400" aria-hidden />Try it on your phone</p><p className="mt-1 text-sm text-white/80">Scan to open the student app.</p></div>
            </motion.div>
          )}
        </div>
      </div>

      <div className="relative border-t border-white/10 bg-navy-900/95 py-3.5 text-sm">
        <Marquee speed={45} items={canteens.map((c) => <span key={c.slug}><b className="tracking-[0.16em] text-brand-400 uppercase">{c.name}</b> <span className="text-white/85">{c.tagline}</span></span>)} />
      </div>
    </section>
  );
}

// ------------------------------------------------------------------ section heading

function Heading({ eyebrow, title, accent, note, dark }: { eyebrow: string; title: string; accent: string; note?: string; dark?: boolean }) {
  return (
    <div className="flex flex-wrap items-end justify-between gap-4">
      <Reveal>
        <p className={`flex items-center gap-3 text-xs font-semibold tracking-[0.2em] uppercase ${dark ? "text-brand-400" : "text-brand-700"}`}><span className="h-px w-8 bg-current" aria-hidden />{eyebrow}</p>
        <h2 className={`mt-3 text-[clamp(2.25rem,5vw,4rem)] leading-[1] font-extrabold tracking-tight ${dark ? "text-white" : "text-navy-900"}`}>
          {title} <span className="bg-gradient-to-r from-brand-500 to-brand-700 bg-clip-text text-transparent">{accent}</span>
        </h2>
      </Reveal>
      {note && <Reveal delay={0.15} className={`max-w-sm text-base sm:ml-auto sm:text-right ${dark ? "text-white/75" : "text-slate-600"}`}>{note}</Reveal>}
    </div>
  );
}

// ------------------------------------------------------------------ canteens: arches that lift and glow

export function CanteenArches({ canteens }: { canteens: LandingCanteen[] }) {
  return (
    <section id="canteens" className="scroll-mt-20 bg-white py-20 sm:py-28">
      <div className="mx-auto max-w-6xl px-4 sm:px-6">
        <Heading eyebrow="The AU Food campus" title="Five canteens." accent="One app." note="Every canteen on campus, its own menu and prices, all in one place." />
        <div className="no-scrollbar -mx-4 mt-14 flex snap-x gap-5 overflow-x-auto px-4 pt-6 pb-6 sm:mx-0 sm:grid sm:grid-cols-3 sm:overflow-visible sm:px-0 lg:grid-cols-5">
          {canteens.map((c, i) => (
            <Reveal key={c.slug} delay={i * 0.08} className="w-56 shrink-0 snap-center sm:w-auto">
              <motion.a href={`/app/canteen/${c.slug}`} whileHover="lift" initial="rest" animate="rest" className="group block text-center">
                <motion.div variants={{ rest: { y: 0, boxShadow: "0 0 0 0 rgb(249 115 22 / 0)" }, lift: { y: -10, boxShadow: "0 24px 44px -16px rgb(249 115 22 / 0.55)" } }} className="relative rounded-t-full rounded-b-3xl border-2 border-brand-400/70 bg-white p-2">
                  <span aria-hidden className="absolute -top-3 left-1/2 h-5 w-5 -translate-x-1/2 rotate-45 rounded-[4px] border-2 border-brand-400 bg-white" />
                  <div className="overflow-hidden rounded-t-full rounded-b-2xl">
                    <motion.img variants={{ rest: { scale: 1 }, lift: { scale: 1.08 } }} transition={{ duration: 0.6 }} src={hd(c.image)} alt="" className="aspect-[3/4] w-full object-cover" />
                  </div>
                </motion.div>
                <p className="mt-4 text-sm font-bold tracking-[0.18em] text-navy-900 uppercase">{c.name}</p>
                <p className="mt-0.5 text-xs text-slate-500">{c.hours}</p>
              </motion.a>
            </Reveal>
          ))}
        </div>
      </div>
    </section>
  );
}

// ------------------------------------------------------------------ dishes: the fanned arc

export function DishSection({ dishes }: { dishes: LandingDish[] }) {
  return (
    <section id="dishes" className="scroll-mt-20 overflow-hidden bg-white pb-20 sm:pb-28">
      <div className="mx-auto max-w-6xl px-4 sm:px-6">
        <Heading eyebrow="Most ordered" title="Pick a" accent="dish." note="Drag the cards, tilt one, then tap + to order it." />
        <Reveal delay={0.1} className="mt-8">
          <DishFan
            items={dishes}
            label="Most ordered dishes"
            action={(d, focusable) => (
              <Link href={`/app/canteen/${(d as LandingDish).slug}`} tabIndex={focusable ? 0 : -1} aria-label={`Order ${d.name} from ${d.canteenName}`} className="grid h-12 w-12 place-items-center rounded-full bg-navy-950 text-white shadow-lg ring-4 ring-white/30 transition hover:scale-110 active:scale-95">
                <Plus className="h-6 w-6" aria-hidden />
              </Link>
            )}
          />
        </Reveal>
      </div>
    </section>
  );
}

// ------------------------------------------------------------------ specials: centre sharp, sides blurred

export function Specials({ dishes, orderHref }: { dishes: LandingDish[]; orderHref: string }) {
  const n = dishes.length;
  const [active, setActive] = useState(0);
  const [wide, setWide] = useState(true);
  const panned = useRef(false);
  useEffect(() => {
    const mq = window.matchMedia("(min-width: 1024px)");
    const sync = () => setWide(mq.matches);
    sync();
    mq.addEventListener("change", sync);
    return () => mq.removeEventListener("change", sync);
  }, []);
  if (!n) return null;
  const go = (s: number) => setActive((a) => (a + s + n) % n);
  const wrap = (i: number) => {
    let d = (i - active) % n;
    if (d > n / 2) d -= n;
    if (d < -n / 2) d += n;
    return d;
  };
  const dish = dishes[active];
  const spacing = wide ? 230 : 150;

  return (
    <section id="specials" className="scroll-mt-20 bg-canvas py-20 sm:py-28">
      <div className="mx-auto max-w-6xl px-4 sm:px-6">
        <Heading eyebrow="One from every kitchen" title="Today's" accent="specials." note="A standout dish from each canteen. Swipe through and tap to order." />
        <div className="mt-12 grid items-center gap-8 lg:grid-cols-[1.6fr_1fr]">
          <div>
            <motion.div
              role="group"
              aria-roledescription="carousel"
              aria-label="Today's specials"
              className="relative h-[340px] select-none overflow-hidden sm:h-[420px]"
              style={{ touchAction: "pan-y" }}
              onPanStart={() => { panned.current = true; }}
              onPanEnd={(_, info) => {
                const steps = Math.round(-info.offset.x / (spacing * 0.6));
                if (steps) go(Math.max(-3, Math.min(3, steps)));
                setTimeout(() => { panned.current = false; }, 0);
              }}
            >
              {dishes.map((d, i) => {
                const off = wrap(i);
                const dist = Math.abs(off);
                return (
                  <motion.button
                    key={d.id}
                    type="button"
                    tabIndex={-1}
                    aria-hidden
                    onClick={() => { if (!panned.current && off !== 0) go(off); }}
                    className="absolute top-1/2 left-1/2 w-[220px] lg:w-[280px]"
                    style={{ zIndex: 50 - dist * 10, marginLeft: wide ? -140 : -110 }}
                    initial={false}
                    animate={{ x: off * spacing, y: "-50%", scale: 1 - Math.min(dist, 3) * 0.16, opacity: dist > 2 ? 0 : 1 - dist * 0.28, filter: `blur(${Math.min(dist, 3) * 3.5}px)` }}
                    transition={{ type: "spring", stiffness: 160, damping: 24 }}
                  >
                    <div className="overflow-hidden rounded-[32px] bg-white p-2 shadow-[0_30px_60px_-28px_rgb(11_31_75/0.6)]">
                      <img src={hd(d.image)} alt="" draggable={false} className="aspect-[4/5] w-full rounded-[26px] object-cover" />
                    </div>
                  </motion.button>
                );
              })}
            </motion.div>
            <div className="mt-4 flex items-center justify-between gap-3">
              <button type="button" onClick={() => go(-1)} aria-label="Previous special" className="grid h-11 w-11 place-items-center rounded-full border border-slate-300 bg-white text-navy-900 transition hover:bg-slate-50 active:scale-95"><ChevronLeft className="h-5 w-5" aria-hidden /></button>
              <div className="flex flex-1 items-center justify-center gap-1.5" aria-hidden>
                {dishes.map((d, i) => <motion.span key={d.id} className="h-1.5 rounded-full bg-navy-900" animate={{ width: i === active ? 28 : 8, opacity: i === active ? 1 : 0.25 }} />)}
              </div>
              <button type="button" onClick={() => go(1)} aria-label="Next special" className="grid h-11 w-11 place-items-center rounded-full bg-navy-900 text-white transition hover:bg-navy-800 active:scale-95"><ChevronRight className="h-5 w-5" aria-hidden /></button>
            </div>
          </div>

          <div className="rounded-3xl border border-slate-200 bg-white p-6 shadow-sm" aria-live="polite">
            <AnimatePresence mode="wait">
              <motion.div key={dish.id} initial={{ opacity: 0, y: 14 }} animate={{ opacity: 1, y: 0 }} exit={{ opacity: 0, y: -10 }} transition={{ duration: 0.3 }}>
                <p className="text-xs font-semibold tracking-[0.18em] text-slate-500 uppercase"><span className="tabular-nums">{active + 1} of {n}</span> · {dish.canteenName}</p>
                <h3 className="mt-2 flex items-center gap-2.5 text-3xl font-extrabold tracking-tight text-navy-900"><VegMark veg={dish.isVeg} />{dish.name}</h3>
                <p className="mt-2 text-slate-600">{dish.description}</p>
                <div className="mt-5 flex items-center justify-between">
                  <p className="text-3xl font-extrabold text-navy-900 tabular-nums">₹{dish.price}</p>
                  <p className="flex items-center gap-1.5 text-sm text-slate-600"><Clock className="h-4 w-4" aria-hidden />Ready in ~{dish.prepMinutes} min</p>
                </div>
                <Link href={`/app/canteen/${dish.slug}`} className="group mt-6 flex items-center justify-between rounded-full bg-navy-900 py-2 pr-2 pl-6 font-bold text-white transition hover:bg-navy-800">
                  Order from {dish.canteenName}<span className="grid h-10 w-10 place-items-center rounded-full bg-brand-500 text-navy-950 transition group-hover:rotate-[-45deg]"><ArrowRight className="h-5 w-5" aria-hidden /></span>
                </Link>
                <a href={orderHref} className="mt-3 block text-center text-sm font-semibold text-brand-700">Or browse every canteen</a>
              </motion.div>
            </AnimatePresence>
          </div>
        </div>
      </div>
    </section>
  );
}

// ------------------------------------------------------------------ how it works

const STEPS = [
  { icon: Smartphone, title: "Order from anywhere", body: "Pick a canteen, add food and pay by UPI in under a minute." },
  { icon: Timer, title: "Track it live", body: "Follow your token from kitchen to counter in real time." },
  { icon: QrCode, title: "Scan and collect", body: "Show your QR code when it's ready. No waiting in line." },
];

export function HowItWorks() {
  return (
    <section id="how" className="scroll-mt-20 bg-navy-950 py-20 text-white sm:py-28">
      <div className="mx-auto max-w-6xl px-4 sm:px-6">
        <Heading dark eyebrow="How it works" title="Three taps to" accent="lunch." />
        <ol className="mt-14 grid gap-5 md:grid-cols-3">
          {STEPS.map(({ icon: Icon, title, body }, i) => (
            <Reveal as="li" key={title} delay={i * 0.12}>
              <motion.div whileHover={{ y: -6 }} className="h-full rounded-3xl border border-white/10 bg-white/[0.04] p-7">
                <div className="flex items-center justify-between">
                  <span className="font-display text-6xl leading-none text-brand-400">0{i + 1}</span>
                  <span className="grid h-12 w-12 place-items-center rounded-2xl bg-brand-500 text-navy-950"><Icon className="h-6 w-6" aria-hidden /></span>
                </div>
                <h3 className="mt-6 text-xl font-bold">{title}</h3>
                <p className="mt-1.5 text-white/70">{body}</p>
              </motion.div>
            </Reveal>
          ))}
        </ol>
      </div>
    </section>
  );
}

// ------------------------------------------------------------------ the canteen reel: scroll down, frames slide sideways

export interface ReelCanteen extends LandingCanteen {
  dishes: LandingDish[];
}

export function CanteenReel({ canteens }: { canteens: ReelCanteen[] }) {
  const ref = useRef<HTMLElement>(null);
  const n = canteens.length;
  const { scrollYProgress } = useScroll({ target: ref, offset: ["start start", "end end"] });
  const x = useTransform(scrollYProgress, [0, 1], ["0vw", `-${(n - 1) * 100}vw`]);
  const [frame, setFrame] = useState(0);
  useMotionValueEvent(scrollYProgress, "change", (p) => setFrame(Math.min(n - 1, Math.max(0, Math.round(p * (n - 1))))));
  if (!n) return null;

  return (
    <section ref={ref} id="reel" aria-label="The canteen reel" className="relative bg-[#05070d] text-white" style={{ height: `${n * 100}vh` }}>
      <div className="sticky top-0 h-[100svh] overflow-hidden">
        <motion.div className="flex h-full" style={{ x, width: `${n * 100}vw` }}>
          {canteens.map((c, i) => <ReelFrame key={c.slug} canteen={c} index={i} total={n} />)}
        </motion.div>
        {/* Static letterbox bars, the film counter and a progress line keep it feeling like a projector. */}
        <div aria-hidden className="pointer-events-none absolute inset-x-0 top-0 h-[7%] bg-[#05070d]" />
        <div aria-hidden className="pointer-events-none absolute inset-x-0 bottom-0 h-[7%] bg-[#05070d]" />
        <div className="absolute inset-x-0 bottom-[2%] z-10 mx-auto flex max-w-6xl items-center gap-4 px-4 sm:px-6">
          <p className="shrink-0 font-display text-lg tracking-widest text-brand-400 tabular-nums" aria-live="polite">0{frame + 1} / 0{n}</p>
          <div className="h-0.5 flex-1 overflow-hidden rounded-full bg-white/15">
            <motion.div className="h-full origin-left bg-brand-400" style={{ scaleX: scrollYProgress }} />
          </div>
          <p className="hidden shrink-0 text-xs tracking-[0.25em] text-white/60 uppercase sm:block">Keep scrolling</p>
        </div>
      </div>
    </section>
  );
}

function ReelFrame({ canteen, index, total }: { canteen: ReelCanteen; index: number; total: number }) {
  return (
    <article className="relative flex h-full w-screen items-center overflow-hidden" aria-label={`${canteen.name}, ${index + 1} of ${total}`}>
      <motion.img src={hd(canteen.image)} alt="" aria-hidden className="absolute inset-0 h-full w-full object-cover" initial={{ scale: 1.25 }} whileInView={{ scale: 1.05 }} viewport={{ amount: 0.5 }} transition={{ duration: 2.4, ease: [0.2, 0.8, 0.2, 1] }} />
      <div className="absolute inset-0 bg-gradient-to-r from-[#05070d]/95 via-[#05070d]/70 to-[#05070d]/25" />
      <Vignette strength={0.7} />
      <FilmGrain opacity={0.14} />

      <div className="relative mx-auto grid w-full max-w-6xl items-center gap-6 px-4 sm:px-6 lg:grid-cols-[1.1fr_1fr] lg:gap-10">
        <motion.div initial={{ opacity: 0, x: -40 }} whileInView={{ opacity: 1, x: 0 }} viewport={{ amount: 0.6 }} transition={{ duration: 0.9, ease: [0.2, 0.9, 0.2, 1] }}>
          <p className="flex items-center gap-3 text-xs font-semibold tracking-[0.3em] text-brand-400 uppercase"><span className="h-px w-8 bg-current" aria-hidden />Reel 0{index + 1} · Now serving</p>
          <h2 className="mt-2 font-display text-[clamp(3.5rem,13vw,9rem)] leading-[0.85] tracking-wide uppercase" style={{ perspective: 800 }}>
            <LetterReveal text={canteen.name} stagger={0.035} delay={0.2} whenVisible />
          </h2>
          <p className="mt-3 max-w-md text-base text-white/85 sm:text-lg">{canteen.tagline}</p>
          <p className="mt-1 flex items-center gap-1.5 text-sm text-white/60"><Clock className="h-4 w-4" aria-hidden />{canteen.hours}</p>
          <Link href={`/app/canteen/${canteen.slug}`} className="group mt-6 inline-flex items-center gap-3 rounded-full bg-brand-500 py-2 pr-2 pl-5 font-bold text-navy-950 transition hover:bg-brand-400">
            Open the menu <span className="grid h-9 w-9 place-items-center rounded-full bg-navy-950 text-white transition group-hover:rotate-[-45deg]"><ArrowRight className="h-4 w-4" aria-hidden /></span>
          </Link>
        </motion.div>

        <div className="grid grid-cols-3 gap-2.5 sm:gap-4">
          {canteen.dishes.slice(0, 3).map((d, k) => (
            <motion.div key={d.id} initial={{ opacity: 0, y: 50, rotate: k === 1 ? 0 : k === 0 ? -6 : 6 }} whileInView={{ opacity: 1, y: k === 1 ? -18 : 0, rotate: k === 1 ? 0 : k === 0 ? -4 : 4 }} viewport={{ amount: 0.5 }} transition={{ delay: 0.2 + k * 0.12, type: "spring", stiffness: 140, damping: 18 }}>
              <TiltCard max={12} className="overflow-hidden rounded-2xl border border-white/15 bg-white/10 p-1.5 backdrop-blur-sm sm:rounded-3xl sm:p-2">
                <img src={hd(d.image)} alt="" className="aspect-[3/4] w-full rounded-xl object-cover sm:rounded-2xl" />
                <div className="px-1 pt-2 pb-1">
                  <p className="truncate text-xs font-bold sm:text-sm">{d.name}</p>
                  <p className="text-xs text-brand-400 tabular-nums">₹{d.price}</p>
                </div>
              </TiltCard>
            </motion.div>
          ))}
        </div>
      </div>
    </article>
  );
}
