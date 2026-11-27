"use client";

import { useEffect, useRef, useState, type ReactNode } from "react";
import { motion } from "motion/react";
import { ChevronLeft, ChevronRight } from "lucide-react";
import { TiltCard, hd } from "./motion";
import { VegMark } from "./ui";

export interface FanDish {
  id: string;
  name: string;
  price: number;
  image: string;
  isVeg: boolean;
  canteenName: string;
}

// Bold card colours with a text colour that reads on each. Picked by position, so neighbours never match.
const COLORS = [
  { bg: "#C2410C", ink: "#FFF4EC" },
  { bg: "#1E3A8A", ink: "#FDE68A" },
  { bg: "#F59E0B", ink: "#3B1D00" },
  { bg: "#15803D", ink: "#ECFCCB" },
  { bg: "#BE185D", ink: "#FFE4F1" },
  { bg: "#6D28D9", ink: "#F3E8FF" },
  { bg: "#B91C1C", ink: "#FFF1F2" },
  { bg: "#0F766E", ink: "#CCFBF1" },
];

const SIZES = {
  lg: { w: 270, h: 380, title: 56, reach: 3 },
  md: { w: 210, h: 300, title: 44, reach: 2 },
};

/**
 * A fanned arc of dish cards. Drag it, tap a side card or use the arrows; the centre card tilts toward
 * the pointer. `action` and `corner` let each page decide what the card's buttons do.
 */
export function DishFan({ items, size = "lg", action, corner, label = "Dishes" }: {
  items: FanDish[];
  size?: keyof typeof SIZES;
  /** `focusable` is false for the side cards, which are hidden from screen readers. */
  action: (dish: FanDish, focusable: boolean) => ReactNode;
  corner?: (dish: FanDish, focusable: boolean) => ReactNode;
  label?: string;
}) {
  const S = SIZES[size];
  const n = items.length;
  const [active, setActive] = useState(Math.floor(n / 2));
  const [wide, setWide] = useState(true);
  const panned = useRef(false);

  useEffect(() => {
    const mq = window.matchMedia("(min-width: 768px)");
    const sync = () => setWide(mq.matches);
    sync();
    mq.addEventListener("change", sync);
    return () => mq.removeEventListener("change", sync);
  }, []);

  if (!n) return null;
  const spacing = S.w * (wide ? 0.82 : 0.62);
  const reach = wide ? S.reach : 2;
  const go = (step: number) => setActive((a) => (a + step + n) % n);
  const wrap = (i: number) => {
    let d = (i - active) % n;
    if (d > n / 2) d -= n;
    if (d < -n / 2) d += n;
    return d;
  };
  const current = items[active];

  return (
    <div>
      <motion.div
        role="group"
        aria-roledescription="carousel"
        aria-label={label}
        className="relative isolate select-none overflow-hidden"
        style={{ height: S.h + 90, touchAction: "pan-y" }}
        onPanStart={() => { panned.current = true; }}
        onPanEnd={(_, info) => {
          const steps = Math.round(-info.offset.x / (spacing * 0.7));
          if (steps) go(Math.max(-3, Math.min(3, steps)));
          setTimeout(() => { panned.current = false; }, 0);
        }}
      >
        {items.map((dish, i) => {
          const d = wrap(i);
          const far = Math.abs(d) > reach;
          const color = COLORS[i % COLORS.length];
          const words = dish.name.toUpperCase().split(" ");
          const longest = Math.max(...words.map((w) => w.length));
          const fontSize = Math.min(S.title, (S.w - 40) / (longest * 0.5));
          return (
            <motion.div
              key={dish.id}
              data-fan-card
              className="absolute top-6 left-1/2"
              style={{ width: S.w, height: S.h, marginLeft: -S.w / 2, zIndex: 100 - Math.abs(d) * 10, pointerEvents: far ? "none" : "auto" }}
              initial={false}
              animate={{ x: d * spacing, y: d * d * 14, rotate: d * 5.5, scale: 1 - Math.abs(d) * 0.05, opacity: far ? 0 : 1 }}
              transition={{ type: "spring", stiffness: 170, damping: 24 }}
              aria-hidden={d !== 0 || undefined}
              onClickCapture={(e) => {
                if (panned.current) { e.preventDefault(); e.stopPropagation(); return; }
                if (d !== 0) { e.preventDefault(); e.stopPropagation(); go(d); }
              }}
            >
              <TiltCard max={d === 0 ? 9 : 0} className="h-full overflow-hidden rounded-[28px] shadow-[0_24px_50px_-20px_rgb(11_31_75/0.55)]" style={{ background: color.bg }}>
                <div className="pointer-events-none absolute inset-2.5 rounded-[22px] border border-dashed" style={{ borderColor: `${color.ink}55` }} />
                <h3 className="absolute inset-x-4 top-5 font-display leading-[0.9] tracking-tight" style={{ color: color.ink, fontSize }}>
                  {words.map((w, k) => <span key={k} className="block">{w}</span>)}
                </h3>
                <div className="absolute left-1/2 aspect-square w-[74%] overflow-hidden rounded-full" style={{ bottom: S.h * 0.16, boxShadow: `0 0 0 6px ${color.ink}33, 0 18px 30px -10px rgb(0 0 0 / 0.55)`, transform: "translateX(-50%) translateZ(40px)" }}>
                  <img src={hd(dish.image)} alt="" draggable={false} loading="lazy" className="h-full w-full object-cover" />
                </div>
                <div className="absolute bottom-4 left-4 flex items-center gap-1.5">
                  <span className="rounded-full bg-white/95 p-1"><VegMark veg={dish.isVeg} /></span>
                  <span className="text-base font-extrabold tabular-nums" style={{ color: color.ink }}>₹{dish.price}</span>
                </div>
                <div className="absolute right-3 bottom-3">{action(dish, d === 0)}</div>
                {corner && <div className="absolute top-3 right-3">{corner(dish, d === 0)}</div>}
              </TiltCard>
            </motion.div>
          );
        })}
      </motion.div>

      <div className="mt-1 flex items-center justify-between gap-3 px-1">
        <p className="min-w-0 truncate text-sm text-slate-600" aria-live="polite">
          <span className="font-bold text-navy-900 tabular-nums">{active + 1} of {n}</span> · {current.name} <span className="text-slate-500">from {current.canteenName}</span>
        </p>
        <div className="flex shrink-0 gap-2">
          <button type="button" onClick={() => go(-1)} aria-label="Previous dish" className="grid h-11 w-11 place-items-center rounded-full border border-slate-300 bg-white text-navy-900 transition hover:bg-slate-50 active:scale-95"><ChevronLeft className="h-5 w-5" aria-hidden /></button>
          <button type="button" onClick={() => go(1)} aria-label="Next dish" className="grid h-11 w-11 place-items-center rounded-full bg-navy-900 text-white transition hover:bg-navy-800 active:scale-95"><ChevronRight className="h-5 w-5" aria-hidden /></button>
        </div>
      </div>
    </div>
  );
}
