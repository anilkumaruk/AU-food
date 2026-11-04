"use client";

import { use, useCallback, useEffect, useRef, useState } from "react";
import { Maximize, Minimize, Volume2, VolumeX } from "lucide-react";
import { api, chime, useLive, useNow } from "@/lib/client";
import { Logo } from "@/components/ui";

const RECENT_MS = 45_000;

export default function TokenDisplay({ params }: { params: Promise<{ slug: string }> }) {
  const { slug } = use(params);
  const [board, setBoard] = useState<any>(null);
  const [missing, setMissing] = useState(false);
  const [sound, setSound] = useState(false);
  const [fullscreen, setFullscreen] = useState(false);
  const [idle, setIdle] = useState(false);
  const now = useNow(1000);
  const known = useRef<Set<string> | null>(null);
  const soundRef = useRef(sound);
  soundRef.current = sound;

  const load = useCallback(async () => {
    try {
      const next = await api(`/api/display/${slug}`);
      const tokens = new Set<string>(next.ready.map((r: any) => r.token));
      if (known.current && [...tokens].some((t) => !known.current?.has(t)) && soundRef.current) chime("ready");
      known.current = tokens;
      setBoard(next);
    } catch (e: any) {
      if (e.status === 404) setMissing(true);
    }
  }, [slug]);

  useEffect(() => { void load(); }, [load]);
  useLive(`/api/events?display=${slug}`, () => void load());

  // Safety net for a TV left running for hours: resync even if a stream drop goes unnoticed.
  useEffect(() => {
    const t = setInterval(() => void load(), 30_000);
    return () => clearInterval(t);
  }, [load]);

  useEffect(() => {
    const onChange = () => setFullscreen(Boolean(document.fullscreenElement));
    document.addEventListener("fullscreenchange", onChange);
    return () => document.removeEventListener("fullscreenchange", onChange);
  }, []);

  useEffect(() => {
    let t: ReturnType<typeof setTimeout>;
    const wake = () => {
      setIdle(false);
      clearTimeout(t);
      t = setTimeout(() => setIdle(true), 4000);
    };
    wake();
    window.addEventListener("mousemove", wake);
    window.addEventListener("touchstart", wake);
    return () => {
      clearTimeout(t);
      window.removeEventListener("mousemove", wake);
      window.removeEventListener("touchstart", wake);
    };
  }, []);

  if (missing) return <div className="grid h-dvh place-items-center bg-navy-950 text-2xl font-bold text-white">Display not found</div>;
  if (!board) return <div className="grid h-dvh place-items-center bg-navy-950"><Logo dark size="lg" /></div>;

  const time = new Date(now).toLocaleTimeString("en-IN", { timeZone: "Asia/Kolkata", hour: "numeric", minute: "2-digit", second: "2-digit" });
  const closedNotice = board.canteen.state === "open" ? null : board.canteen.state === "paused" ? "New orders paused. Current orders are still being served." : "Not taking orders right now.";

  return (
    <div className={`flex h-dvh flex-col overflow-hidden bg-navy-950 text-white ${idle ? "cursor-none" : ""}`}>
      <header className="flex items-center justify-between gap-4 px-[3vw] py-[2vh]">
        <div className="flex items-center gap-[2vw]">
          <Logo dark size="md" />
          <h1 className="text-[clamp(1.25rem,3vw,3.5rem)] leading-none font-extrabold tracking-tight">{board.canteen.name}</h1>
        </div>
        <div className="flex items-center gap-3">
          <div className={`flex gap-2 transition-opacity ${idle ? "opacity-0" : "opacity-100"}`}>
            <button type="button" aria-pressed={sound} onClick={() => { setSound(!sound); if (!sound) chime("ready"); }} aria-label={sound ? "Turn sound off" : "Turn sound on"} className="grid h-11 w-11 place-items-center rounded-xl bg-white/10 hover:bg-white/20">
              {sound ? <Volume2 className="h-5 w-5" aria-hidden /> : <VolumeX className="h-5 w-5" aria-hidden />}
            </button>
            <button type="button" onClick={() => (document.fullscreenElement ? document.exitFullscreen() : document.documentElement.requestFullscreen())} aria-label={fullscreen ? "Exit full screen" : "Enter full screen"} className="grid h-11 w-11 place-items-center rounded-xl bg-white/10 hover:bg-white/20">
              {fullscreen ? <Minimize className="h-5 w-5" aria-hidden /> : <Maximize className="h-5 w-5" aria-hidden />}
            </button>
          </div>
          <time className="text-[clamp(1.1rem,2.6vw,3rem)] font-bold tabular-nums">{time}</time>
        </div>
      </header>

      {closedNotice && <p className="mx-[3vw] mb-[1.5vh] rounded-xl bg-amber-400 px-4 py-2 text-center text-[clamp(0.9rem,1.6vw,1.75rem)] font-bold text-navy-950">{closedNotice}</p>}

      <main className="grid min-h-0 flex-1 grid-cols-2 gap-[1.5vw] px-[3vw] pb-[3vh]">
        <Column title="Preparing" count={board.preparing.length} empty="All caught up">
          {board.preparing.map((token: string) => (
            <span key={token} className="grid animate-rise place-items-center rounded-[1.2vw] bg-white/10 py-[1.6vh] text-[clamp(1.6rem,4.6vw,6rem)] leading-none font-extrabold tracking-tight text-navy-100">{token}</span>
          ))}
        </Column>
        <Column title="Ready for pickup" count={board.ready.length} tone="ready" empty="Tokens appear here when ready">
          {board.ready.map((r: any) => {
            const recent = now - new Date(r.readyAt).getTime() < RECENT_MS;
            return (
              <span key={r.token} className={`grid place-items-center rounded-[1.2vw] py-[1.6vh] text-[clamp(1.6rem,4.6vw,6rem)] leading-none font-extrabold tracking-tight ${recent ? "animate-glow bg-brand-500 text-navy-950" : "bg-green-600 text-white"}`} data-recent={recent}>{r.token}</span>
            );
          })}
        </Column>
      </main>
    </div>
  );
}

function Column({ title, count, tone, empty, children }: { title: string; count: number; tone?: "ready"; empty: string; children: React.ReactNode }) {
  return (
    <section aria-label={title} className={`flex min-h-0 flex-col rounded-[1.5vw] p-[1.5vw] ${tone === "ready" ? "bg-green-950/70 ring-1 ring-green-500/40" : "bg-white/5"}`}>
      <h2 className={`mb-[1.5vh] flex items-center justify-between text-[clamp(1rem,2.4vw,2.75rem)] font-extrabold tracking-wide uppercase ${tone === "ready" ? "text-green-300" : "text-navy-100"}`}>
        {title}<span className="tabular-nums opacity-70">{count}</span>
      </h2>
      {count === 0 ? (
        <p className="grid flex-1 place-items-center text-center text-[clamp(1rem,2vw,2.25rem)] font-medium text-white/50">{empty}</p>
      ) : (
        <div className="grid min-h-0 flex-1 grid-cols-2 content-start gap-[1vw] overflow-hidden xl:grid-cols-3">{children}</div>
      )}
    </section>
  );
}
