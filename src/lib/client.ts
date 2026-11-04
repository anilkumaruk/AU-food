"use client";

import { useCallback, useEffect, useRef, useState } from "react";
import { useRouter } from "next/navigation";

export class ClientError extends Error {
  constructor(message: string, public status: number, public code?: string) {
    super(message);
  }
}

const SURFACE_BY_PATH: Record<string, string> = { app: "customer", admin: "admin", kitchen: "kitchen", counter: "counter", super: "super" };

export async function api<T = any>(url: string, init?: { method?: string; body?: unknown }): Promise<T> {
  const surface = SURFACE_BY_PATH[window.location.pathname.split("/")[1]];
  let res: Response;
  try {
    res = await fetch(url, {
      method: init?.method ?? (init?.body !== undefined ? "POST" : "GET"),
      headers: { ...(init?.body !== undefined ? { "Content-Type": "application/json" } : {}), ...(surface ? { "x-auf-surface": surface } : {}) },
      body: init?.body !== undefined ? JSON.stringify(init.body) : undefined,
      cache: "no-store",
    });
  } catch {
    throw new ClientError("Can't reach AU Food. Check your connection and try again.", 0, "NETWORK");
  }
  const data = await res.json().catch(() => ({}));
  if (!res.ok) throw new ClientError(data.error ?? "Something went wrong.", res.status, data.code);
  return data as T;
}

// ------------------------------------------------------------------ live updates

type Listener = (e: { type: string; orderId?: string }) => void;
interface Channel { source?: EventSource; listeners: Set<Listener> }
const channels = new Map<string, Channel>();

function openChannel(url: string, ch: Channel) {
  if (ch.source) return;
  ch.source = new EventSource(url);
  ch.source.onmessage = (m) => {
    const event = JSON.parse(m.data);
    ch.listeners.forEach((l) => l(event));
  };
}

function closeChannel(ch: Channel) {
  ch.source?.close();
  ch.source = undefined;
}

// Browsers allow about six connections per host over HTTP/1.1, so a background tab gives up its
// stream and catches up when it returns. Otherwise a demo with many tabs open would stall.
if (typeof document !== "undefined") {
  document.addEventListener("visibilitychange", () => {
    channels.forEach((ch, url) => {
      if (document.hidden) closeChannel(ch);
      else {
        openChannel(url, ch);
        ch.listeners.forEach((l) => l({ type: "resync" }));
      }
    });
  });
}

export function useLive(url: string | null, listener: Listener) {
  const ref = useRef(listener);
  ref.current = listener;
  useEffect(() => {
    if (!url) return;
    const stable: Listener = (e) => ref.current(e);
    let ch = channels.get(url);
    if (!ch) channels.set(url, (ch = { listeners: new Set() }));
    ch.listeners.add(stable);
    if (!document.hidden) openChannel(url, ch);
    return () => {
      ch.listeners.delete(stable);
      if (ch.listeners.size === 0) {
        closeChannel(ch);
        channels.delete(url);
      }
    };
  }, [url]);
}

export type SurfaceName = "customer" | "admin" | "kitchen" | "counter" | "super";

/** Loads an endpoint and keeps it fresh from the live stream. Sends signed-out users to login. */
export function useData<T = any>(url: string | null, surface: SurfaceName) {
  const router = useRouter();
  const [data, setData] = useState<T | null>(null);
  const [error, setError] = useState<string | null>(null);
  const seq = useRef(0);
  const timer = useRef<ReturnType<typeof setTimeout> | undefined>(undefined);

  const reload = useCallback(async () => {
    if (!url) return;
    const mine = ++seq.current;
    try {
      const result = await api<T>(url);
      if (mine === seq.current) {
        setData(result);
        setError(null);
      }
      return result;
    } catch (e) {
      if (mine !== seq.current) return;
      if (e instanceof ClientError && e.status === 401) router.replace(`/login?surface=${surface}`);
      else setError((e as Error).message);
    }
  }, [url, surface, router]);

  useEffect(() => {
    void reload();
    return () => clearTimeout(timer.current);
  }, [reload]);

  useLive(url ? `/api/events?surface=${surface}` : null, () => {
    clearTimeout(timer.current);
    timer.current = setTimeout(() => void reload(), 80);
  });

  return { data, error, reload, setData };
}

// ------------------------------------------------------------------ formatting

export const inr = (n: number) => `₹${n.toLocaleString("en-IN")}`;

export const clock = (iso?: string | Date | null) =>
  iso ? new Date(iso).toLocaleTimeString("en-IN", { timeZone: "Asia/Kolkata", hour: "numeric", minute: "2-digit" }) : "—";

export const shortDate = (iso?: string | null) =>
  iso ? new Date(iso).toLocaleDateString("en-IN", { timeZone: "Asia/Kolkata", day: "numeric", month: "short" }) : "—";

export const dateTime = (iso?: string | null) => (iso ? `${shortDate(iso)}, ${clock(iso)}` : "—");

export const hhmm12 = (hhmm: string) => {
  const [h, m] = hhmm.split(":").map(Number);
  return `${h % 12 || 12}${m ? `:${String(m).padStart(2, "0")}` : ""}${h < 12 ? "am" : "pm"}`;
};

export const minutesUntil = (iso: string, now: number) => Math.round((new Date(iso).getTime() - now) / 60_000);

export function useNow(intervalMs = 15_000) {
  const [now, setNow] = useState(() => Date.now());
  useEffect(() => {
    const t = setInterval(() => setNow(Date.now()), intervalMs);
    return () => clearInterval(t);
  }, [intervalMs]);
  return now;
}

/** Short two-note chime. Browsers only allow sound after the user has interacted with the page. */
export function chime(kind: "ready" | "new" = "ready") {
  try {
    const ctx = new AudioContext();
    const notes = kind === "ready" ? [784, 1047] : [523, 659];
    notes.forEach((freq, i) => {
      const osc = ctx.createOscillator();
      const gain = ctx.createGain();
      osc.frequency.value = freq;
      osc.connect(gain).connect(ctx.destination);
      const t = ctx.currentTime + i * 0.18;
      gain.gain.setValueAtTime(0.0001, t);
      gain.gain.exponentialRampToValueAtTime(0.25, t + 0.02);
      gain.gain.exponentialRampToValueAtTime(0.0001, t + 0.4);
      osc.start(t);
      osc.stop(t + 0.42);
    });
    setTimeout(() => void ctx.close(), 1200);
  } catch {
    // Sound is a nicety; the screen still updates without it.
  }
}
