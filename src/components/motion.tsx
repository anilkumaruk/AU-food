"use client";

import { useRef, type ReactNode } from "react";
import { MotionConfig, motion, useMotionValue, useSpring, useTransform, type HTMLMotionProps } from "motion/react";

// Shared motion pieces. MotionConfig "user" turns movement off for anyone who asks their OS for less motion.

export function MotionProvider({ children }: { children: ReactNode }) {
  return <MotionConfig reducedMotion="user" transition={{ type: "spring", stiffness: 260, damping: 28 }}>{children}</MotionConfig>;
}

/** The 1280px photo for big placements; menu thumbnails keep the small file. */
export const hd = (src: string) => src.replace(/^\/food\/([^/]+)\.(jpg|png)$/, "/food/hd/$1.jpg");

/** Fades and lifts its children in the first time they scroll into view. */
export function Reveal({ children, delay = 0, y = 24, className, as = "div" }: { children: ReactNode; delay?: number; y?: number; className?: string; as?: "div" | "section" | "li" }) {
  const Tag = motion[as];
  return (
    <Tag className={className} initial={{ opacity: 0, y }} whileInView={{ opacity: 1, y: 0 }} viewport={{ once: true, margin: "0px 0px -10% 0px" }} transition={{ duration: 0.6, delay, ease: [0.2, 0.8, 0.2, 1] }}>
      {children}
    </Tag>
  );
}

/** Splits a line into words that rise one after another. */
export function RiseWords({ text, className, delay = 0 }: { text: string; className?: string; delay?: number }) {
  return (
    <span className={className}>
      <span className="sr-only">{text}</span>
      {text.split(" ").map((w, i) => (
        <span key={i} aria-hidden className="inline-block overflow-hidden pb-[0.08em] align-bottom">
          <motion.span className="inline-block" initial={{ y: "110%" }} animate={{ y: 0 }} transition={{ duration: 0.8, delay: delay + i * 0.08, ease: [0.2, 0.9, 0.2, 1] }}>
            {w}&nbsp;
          </motion.span>
        </span>
      ))}
    </span>
  );
}

/** A card that tilts toward the pointer and presses down on click. */
export function TiltCard({ children, max = 10, className, style, ...rest }: { children: ReactNode; max?: number } & HTMLMotionProps<"div">) {
  const ref = useRef<HTMLDivElement>(null);
  const px = useMotionValue(0.5);
  const py = useMotionValue(0.5);
  const sx = useSpring(px, { stiffness: 180, damping: 18 });
  const sy = useSpring(py, { stiffness: 180, damping: 18 });
  const rotateY = useTransform(sx, [0, 1], [-max, max]);
  const rotateX = useTransform(sy, [0, 1], [max, -max]);
  const glareX = useTransform(sx, [0, 1], ["0%", "100%"]);
  const glareY = useTransform(sy, [0, 1], ["0%", "100%"]);
  const glare = useTransform([glareX, glareY], ([x, y]) => `radial-gradient(circle at ${x} ${y}, rgb(255 255 255 / 0.28), transparent 55%)`);

  return (
    <motion.div
      ref={ref}
      className={`relative ${className ?? ""}`}
      style={{ ...style, rotateX, rotateY, transformPerspective: 900, transformStyle: "preserve-3d" }}
      onPointerMove={(e) => {
        const r = ref.current?.getBoundingClientRect();
        if (!r || e.pointerType === "touch") return;
        px.set((e.clientX - r.left) / r.width);
        py.set((e.clientY - r.top) / r.height);
      }}
      onPointerLeave={() => { px.set(0.5); py.set(0.5); }}
      whileTap={{ scale: 0.97 }}
      {...rest}
    >
      {children}
      <motion.span aria-hidden className="pointer-events-none absolute inset-0 rounded-[inherit]" style={{ background: glare }} />
    </motion.div>
  );
}

/** An endless strip of items scrolling sideways, like a news ticker. Pauses on hover. */
export function Marquee({ items, className, speed = 40 }: { items: ReactNode[]; className?: string; speed?: number }) {
  const row = (hidden: boolean) => (
    <div className="flex shrink-0 items-center gap-6 pr-6" aria-hidden={hidden || undefined}>
      {items.map((it, i) => <span key={i} className="flex shrink-0 items-center gap-6 whitespace-nowrap">{it}<span className="text-brand-400" aria-hidden>◆</span></span>)}
    </div>
  );
  return (
    <div className={`group overflow-hidden ${className ?? ""}`}>
      <div className="flex w-max animate-marquee group-hover:[animation-play-state:paused]" style={{ animationDuration: `${speed}s` }}>
        {row(false)}
        {row(true)}
      </div>
    </div>
  );
}

// ------------------------------------------------------------------ cinema pieces

// A tiny SVG noise tile: film grain without an image file.
const GRAIN = `url("data:image/svg+xml,%3Csvg xmlns='http://www.w3.org/2000/svg' width='160' height='160'%3E%3Cfilter id='n'%3E%3CfeTurbulence type='fractalNoise' baseFrequency='0.9' numOctaves='2' stitchTiles='stitch'/%3E%3C/filter%3E%3Crect width='100%25' height='100%25' filter='url(%23n)' opacity='0.55'/%3E%3C/svg%3E")`;

/** Moving film grain over a photo. Purely decorative. */
export function FilmGrain({ opacity = 0.12 }: { opacity?: number }) {
  return <div aria-hidden className="pointer-events-none absolute -inset-[50%] animate-grain mix-blend-overlay" style={{ backgroundImage: GRAIN, opacity }} />;
}

/** Darkened corners, like a lens. */
export function Vignette({ strength = 0.55 }: { strength?: number }) {
  return <div aria-hidden className="pointer-events-none absolute inset-0" style={{ background: `radial-gradient(ellipse at center, transparent 45%, rgb(7 20 51 / ${strength}) 100%)` }} />;
}

/** Black bars that start closed and slide apart, like a film opening. `rest` is how much bar stays. */
export function Letterbox({ delay = 0, rest = "0%", duration = 1.2 }: { delay?: number; rest?: string; duration?: number }) {
  const t = { duration, delay, ease: [0.7, 0, 0.2, 1] as const };
  return (
    <>
      <motion.div aria-hidden className="pointer-events-none absolute inset-x-0 top-0 z-20 bg-[#05070d]" initial={{ height: "50%" }} animate={{ height: rest }} transition={t} />
      <motion.div aria-hidden className="pointer-events-none absolute inset-x-0 bottom-0 z-20 bg-[#05070d]" initial={{ height: "50%" }} animate={{ height: rest }} transition={t} />
    </>
  );
}

/** A title whose letters drop in one after another. */
export function LetterReveal({ text, className, delay = 0, stagger = 0.04, whenVisible }: { text: string; className?: string; delay?: number; stagger?: number; /** Replay each time it scrolls into view, instead of once on load. */ whenVisible?: boolean }) {
  const show = { opacity: 1, y: 0, rotateX: 0 };
  return (
    <span className={className}>
      <span className="sr-only">{text}</span>
      <span aria-hidden className="inline-block">
        {Array.from(text).map((ch, i) => (
          <motion.span key={i} className="inline-block" initial={{ opacity: 0, y: "0.6em", rotateX: -70 }} {...(whenVisible ? { whileInView: show, viewport: { amount: 0.5 } } : { animate: show })} transition={{ duration: 0.7, delay: delay + i * stagger, ease: [0.2, 0.9, 0.2, 1] }} style={{ transformOrigin: "50% 100%" }}>
            {ch === " " ? " " : ch}
          </motion.span>
        ))}
      </span>
    </span>
  );
}
