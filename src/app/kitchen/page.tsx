"use client";

import { useEffect, useRef, useState } from "react";
import { BellRing, ChefHat, Clock, Eye, Flame, Printer, Volume2, VolumeX } from "lucide-react";
import { StaffHeader } from "@/components/StaffHeader";
import { Button, ErrorNote, Modal, Spinner, StatusBadge, VegMark } from "@/components/ui";
import { api, chime, clock, minutesUntil, useData, useNow } from "@/lib/client";
import { printKitchenTicket } from "@/lib/printTicket";

export default function KitchenPage() {
  const { data, error, reload } = useData("/api/staff/orders", "kitchen");
  const now = useNow(15_000);
  const [sound, setSound] = useState(false);
  const [detail, setDetail] = useState<any>(null);
  const [actionError, setActionError] = useState<string | null>(null);
  const [busyId, setBusyId] = useState<string | null>(null);

  const known = useRef<Set<string> | null>(null);
  const [fresh, setFresh] = useState<Set<string>>(new Set());
  useEffect(() => {
    if (!data) return;
    const ids = new Set<string>(data.orders.filter((o: any) => o.status === "placed").map((o: any) => o.id));
    if (known.current) {
      const incoming = [...ids].filter((id) => !known.current?.has(id));
      if (incoming.length) {
        if (sound) chime("new");
        setFresh(new Set(incoming));
      }
    }
    known.current = new Set([...(known.current ?? []), ...ids]);
  }, [data, sound]);

  const act = async (id: string, action: string) => {
    setBusyId(id);
    setActionError(null);
    try {
      await api(`/api/staff/orders/${id}`, { body: { action } });
      await reload();
    } catch (e) {
      setActionError((e as Error).message);
      await reload();
    } finally {
      setBusyId(null);
    }
  };

  if (!data) return error ? <div className="p-4"><ErrorNote>{error}</ErrorNote></div> : <Spinner label="Connecting to the kitchen" />;

  const orders = data.orders as any[];
  const oldestFirst = (list: any[]) => [...list].sort((a, b) => a.createdAt.localeCompare(b.createdAt));
  const newOrders = oldestFirst(orders.filter((o) => o.status === "placed"));
  const preparing = oldestFirst(orders.filter((o) => o.status === "accepted" || o.status === "preparing"));
  const completed = orders.filter((o) => o.status === "ready").sort((a, b) => (b.readyAt ?? "").localeCompare(a.readyAt ?? ""));

  const columns = [
    { title: "New orders", icon: BellRing, tone: "bg-brand-500 text-navy-950", list: newOrders },
    { title: "Preparing", icon: Flame, tone: "bg-navy-700 text-white", list: preparing },
    { title: "Completed", icon: ChefHat, tone: "bg-green-700 text-white", list: completed },
  ];

  return (
    <div className="flex min-h-dvh flex-col bg-slate-200 lg:h-dvh">
      <StaffHeader surface="kitchen" title={`${data.canteen?.name} Kitchen`} subtitle={`Kitchen display · ${clock(new Date(now))}`}>
        <button type="button" aria-pressed={sound} onClick={() => { setSound(!sound); if (!sound) chime("new"); }} className="flex h-10 items-center gap-2 rounded-xl bg-white/10 px-3 text-sm font-semibold hover:bg-white/20">
          {sound ? <Volume2 className="h-4 w-4" aria-hidden /> : <VolumeX className="h-4 w-4" aria-hidden />}{sound ? "Sound on" : "Sound off"}
        </button>
      </StaffHeader>
      {actionError && <div className="px-3 pt-3"><ErrorNote>{actionError}</ErrorNote></div>}
      <div className="grid min-h-0 flex-1 gap-3 p-3 md:grid-cols-3">
        {columns.map(({ title, icon: Icon, tone, list }) => (
          <section key={title} aria-label={title} className="flex min-h-0 flex-col rounded-2xl bg-slate-100">
            <h2 className={`flex items-center justify-between rounded-t-2xl px-4 py-3 text-sm font-extrabold tracking-wider uppercase ${tone}`}>
              <span className="flex items-center gap-2"><Icon className="h-4 w-4" aria-hidden />{title}</span>
              <span className="rounded-full bg-white/25 px-2.5 py-0.5 tabular-nums">{list.length}</span>
            </h2>
            <div className="min-h-0 flex-1 space-y-3 overflow-y-auto p-3">
              {list.map((o) => (
                <Ticket key={o.id} order={o} now={now} isFresh={fresh.has(o.id)} busy={busyId === o.id} onAct={act} onView={() => setDetail(o)} />
              ))}
              {!list.length && <p className="py-10 text-center text-sm text-slate-500">Nothing here right now</p>}
            </div>
          </section>
        ))}
      </div>
      <Modal open={Boolean(detail)} onClose={() => setDetail(null)} title={`Order ${detail?.token ?? ""}`}>
        {detail && (
          <div className="space-y-3 text-sm">
            <StatusBadge status={detail.status} />
            <ul className="space-y-2">
              {detail.lines.map((l: any, i: number) => (
                <li key={i} className="flex gap-3 rounded-xl bg-slate-50 p-2">
                  <img src={l.image} alt="" className="h-12 w-12 rounded-lg object-cover" />
                  <div><p className="font-semibold">{l.qty} × {l.name}</p>{l.options.length > 0 && <p className="text-xs text-slate-600">{l.options.map((x: any) => x.name).join(", ")}</p>}{l.instructions && <p className="text-xs font-semibold text-brand-700">{l.instructions}</p>}</div>
                </li>
              ))}
            </ul>
            <p className="text-slate-600">Ordered {clock(detail.placedAt)} · pickup {clock(detail.pickupAt)} · {detail.number}</p>
            {(detail.status === "accepted" || detail.status === "preparing") && (
              <Button variant="outline" className="w-full" onClick={() => printKitchenTicket(detail, data.canteen?.name ?? "", true)}><Printer className="h-4 w-4" aria-hidden />Print ticket copy</Button>
            )}
          </div>
        )}
      </Modal>
    </div>
  );
}

function Ticket({ order: o, now, isFresh, busy, onAct, onView }: { order: any; now: number; isFresh: boolean; busy: boolean; onAct: (id: string, a: string) => void; onView: () => void }) {
  const left = minutesUntil(o.pickupAt, now);
  const late = left < 0 && o.status !== "ready";
  const action = { placed: { key: "accept", label: "Accept order" }, accepted: { key: "start", label: "Start preparing" }, preparing: { key: "ready", label: "Mark ready" } }[o.status as string] as { key: string; label: string } | undefined;
  return (
    <article className={`rounded-2xl bg-white p-3.5 shadow-sm ${isFresh ? "animate-pop ring-2 ring-brand-500" : ""} ${late ? "ring-2 ring-red-600" : ""}`} data-token={o.token}>
      <div className="flex items-start justify-between gap-2">
        <p className="text-3xl font-extrabold tracking-tight text-navy-900">{o.token}</p>
        <div className="text-right text-xs text-slate-500">
          <p>Ordered {clock(o.placedAt)}</p>
          {o.status !== "ready" ? (
            <p className={`mt-0.5 inline-flex items-center gap-1 font-bold ${late ? "text-red-700" : "text-navy-900"}`}><Clock className="h-3 w-3" aria-hidden />{late ? `${-left} min late` : `Due in ${left} min`}</p>
          ) : <p className="mt-0.5 font-bold text-green-800">Ready {clock(o.readyAt)}</p>}
        </div>
      </div>
      <ul className="mt-2 space-y-1.5">
        {o.lines.map((l: any, i: number) => (
          <li key={i} className="text-[15px] leading-snug">
            <span className="flex items-start gap-1.5 font-semibold text-slate-900"><span className="mt-0.5"><VegMark veg={l.isVeg} /></span><span><span className="tabular-nums text-brand-700">{l.qty}×</span> {l.name}</span></span>
            {l.options.length > 0 && <span className="block pl-5.5 text-xs text-slate-600">{l.options.map((x: any) => x.name).join(", ")}</span>}
            {l.instructions && <span className="mt-0.5 ml-5.5 inline-block rounded bg-amber-100 px-1.5 py-0.5 text-xs font-semibold text-amber-900">{l.instructions}</span>}
          </li>
        ))}
      </ul>
      <div className="mt-3 flex gap-2">
        {action && <Button size="md" className="flex-1" loading={busy} variant={o.status === "preparing" ? "success" : o.status === "placed" ? "accent" : "primary"} onClick={() => onAct(o.id, action.key)}>{action.label}</Button>}
        <Button size="md" variant="outline" aria-label={`View details for ${o.token}`} className={action ? "" : "w-full"} onClick={onView}><Eye className="h-4 w-4" aria-hidden />{!action && "Details"}</Button>
      </div>
    </article>
  );
}
