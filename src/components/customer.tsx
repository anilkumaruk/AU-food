"use client";

import { createContext, useCallback, useContext, useEffect, useRef, useState, type ReactNode } from "react";
import Link from "next/link";
import { usePathname } from "next/navigation";
import { AnimatePresence, motion } from "motion/react";
import { Bell, ChevronRight, Heart, Home, Minus, Plus, Receipt, ShoppingBag, User } from "lucide-react";
import { api, ClientError, dateTime, inr, useData, useLive } from "@/lib/client";
import { Button, ErrorNote, Logo, Modal, Toast, VegMark, inputClass } from "./ui";

interface CustomerCtx {
  me: any;
  cart: any;
  setCart: (c: any) => void;
  favourites: string[];
  setFavourites: (f: string[]) => void;
  toggleFavourite: (id: string) => void;
  openItem: (item: any) => void;
  /** Adds one of the item; `from` is the photo to fly into the cart bar. */
  quickAdd: (item: any, from?: HTMLElement | null) => Promise<void>;
  notify: (title: string, body?: string) => void;
}

const Ctx = createContext<CustomerCtx | null>(null);
export const useCustomer = () => useContext(Ctx) as CustomerCtx;

export function CustomerShell({ children }: { children: ReactNode }) {
  const { data: me } = useData("/api/me?surface=customer", "customer");
  const { data: cart, setData: setCart, reload: reloadCart } = useData("/api/cart", "customer");
  const { data: inbox, reload: reloadInbox } = useData("/api/notifications", "customer");
  const [favourites, setFavourites] = useState<string[]>([]);
  const [sheet, setSheet] = useState<any>(null);
  const [conflict, setConflict] = useState<{ body: any; message: string } | null>(null);
  const [toast, setToast] = useState<{ title: string; body?: string } | null>(null);
  const [bellOpen, setBellOpen] = useState(false);
  const [flights, setFlights] = useState<{ id: number; src: string; from: DOMRect }[]>([]);
  const cartBar = useRef<HTMLDivElement>(null);
  const pathname = usePathname();

  // The added dish's photo arcs from its card into the cart bar.
  const fly = useCallback((el: HTMLElement | null | undefined, src: string) => {
    if (!el || window.matchMedia("(prefers-reduced-motion: reduce)").matches) return;
    setFlights((f) => [...f, { id: Date.now() + Math.random(), src, from: el.getBoundingClientRect() }]);
  }, []);

  const seen = useRef<string | null | undefined>(undefined);
  useEffect(() => {
    if (!inbox) return;
    const latest = inbox.notifications[0];
    if (seen.current !== undefined && latest && latest.id !== seen.current) {
      setToast({ title: latest.title, body: latest.body });
      if (typeof Notification !== "undefined" && Notification.permission === "granted" && document.hidden) new Notification(latest.title, { body: latest.body });
    }
    seen.current = latest?.id ?? null;
  }, [inbox]);

  useLive("/api/events?surface=customer", () => void reloadCart());

  const notify = useCallback((title: string, body?: string) => setToast({ title, body }), []);

  const add = useCallback(async (body: any) => {
    try {
      setCart(await api("/api/cart", { body: { op: "add", ...body } }));
      return true;
    } catch (e) {
      if (e instanceof ClientError && e.code === "CART_OTHER_CANTEEN") {
        setConflict({ body, message: e.message });
        return false;
      }
      throw e;
    }
  }, [setCart]);

  const openItem = useCallback((item: any) => setSheet(item), []);

  const quickAdd = useCallback(async (item: any, from?: HTMLElement | null) => {
    if (item.groups.length > 0) return setSheet(item);
    try {
      if (await add({ itemId: item.id, qty: 1 })) fly(from, item.image);
    } catch (e) {
      setToast({ title: "Couldn't add that item", body: (e as Error).message });
    }
  }, [add, fly]);

  const toggleFavourite = useCallback(async (id: string) => {
    setFavourites((f) => (f.includes(id) ? f.filter((x) => x !== id) : [...f, id]));
    const res = await api("/api/favourites", { body: { itemId: id } }).catch(() => null);
    if (res) setFavourites(res.favourites);
  }, []);

  const hideCartBar = pathname === "/app/cart" || pathname.startsWith("/app/order/") || pathname.startsWith("/app/pay/");

  return (
    <Ctx.Provider value={{ me, cart, setCart, favourites, setFavourites, toggleFavourite, openItem, quickAdd, notify }}>
      <div className="mx-auto min-h-dvh max-w-3xl bg-canvas pb-36 md:pb-28">
        <header className="sticky top-0 z-30 flex items-center justify-between bg-canvas/90 px-4 py-3 backdrop-blur">
          <Link href="/app" aria-label="AU Food home"><Logo size="sm" /></Link>
          <button
            type="button"
            aria-label={`Notifications${inbox?.unread ? `, ${inbox.unread} unread` : ""}`}
            className="relative grid h-11 w-11 place-items-center rounded-full bg-white shadow-sm"
            onClick={() => {
              setBellOpen(true);
              void api("/api/notifications", { body: {} }).then(() => reloadInbox());
            }}
          >
            <Bell className="h-5 w-5 text-navy-900" aria-hidden />
            {inbox?.unread > 0 && <span className="absolute -top-0.5 -right-0.5 grid h-5 min-w-5 place-items-center rounded-full bg-red-700 px-1 text-[11px] font-bold text-white">{inbox.unread}</span>}
          </button>
        </header>
        <main>{children}</main>
      </div>

      <AnimatePresence>
        {!hideCartBar && cart?.count > 0 && (
          <motion.div ref={cartBar} key="cart-bar" className="fixed inset-x-0 bottom-[68px] z-30 px-3 pb-2" initial={{ y: 90, opacity: 0 }} animate={{ y: 0, opacity: 1 }} exit={{ y: 90, opacity: 0 }}>
            {/* Re-keyed on the count, so the bar gives a little bounce every time something lands in it. */}
            <motion.div key={cart.count} initial={{ scale: 0.95 }} animate={{ scale: 1 }} transition={{ type: "spring", stiffness: 500, damping: 14 }} className="mx-auto max-w-3xl">
              <Link href="/app/cart" className="flex items-center justify-between gap-3 rounded-2xl bg-brand-500 px-4 py-3 font-semibold text-navy-950 shadow-lg">
                <span className="flex min-w-0 items-center gap-2"><ShoppingBag className="h-5 w-5 shrink-0" aria-hidden /><span className="truncate">{cart.count} item{cart.count > 1 ? "s" : ""} · {cart.canteen?.name}</span></span>
                <span className="flex shrink-0 items-center gap-1">{inr(cart.subtotal)} <ChevronRight className="h-4 w-4" aria-hidden /></span>
              </Link>
            </motion.div>
          </motion.div>
        )}
      </AnimatePresence>

      {flights.map((f) => {
        const bar = cartBar.current?.getBoundingClientRect();
        const tx = bar ? bar.left + 28 : window.innerWidth / 2 - 20;
        const ty = bar ? bar.top + 14 : window.innerHeight - 120;
        return (
          <motion.img
            key={f.id}
            src={f.src}
            alt=""
            aria-hidden
            className="pointer-events-none fixed z-[60] object-cover shadow-xl"
            initial={{ left: f.from.left, top: f.from.top, width: f.from.width, height: f.from.height, borderRadius: 16, opacity: 1 }}
            animate={{ left: tx, top: ty, width: 36, height: 36, borderRadius: 999, opacity: 0.4 }}
            transition={{ left: { duration: 0.7, ease: [0.4, 0, 0.6, 1] }, top: { duration: 0.7, ease: [0.5, -0.5, 0.8, 1] }, default: { duration: 0.7 } }}
            onAnimationComplete={() => setFlights((all) => all.filter((x) => x.id !== f.id))}
          />
        );
      })}

      <nav aria-label="Main" className="fixed inset-x-0 bottom-0 z-30 border-t border-slate-200 bg-white pb-[env(safe-area-inset-bottom)]">
        <div className="mx-auto grid max-w-3xl grid-cols-4">
          {[
            { href: "/app", label: "Home", icon: Home, exact: true },
            { href: "/app/orders", label: "Orders", icon: Receipt },
            { href: "/app/favourites", label: "Favourites", icon: Heart },
            { href: "/app/profile", label: "Profile", icon: User },
          ].map(({ href, label, icon: Icon, exact }) => {
            const active = exact ? pathname === href : pathname.startsWith(href);
            return (
              <Link key={href} href={href} aria-current={active ? "page" : undefined} className={`flex h-[68px] flex-col items-center justify-center gap-1 text-xs font-medium ${active ? "text-navy-900" : "text-slate-500"}`}>
                <Icon className={`h-5 w-5 ${active ? "text-brand-700" : ""}`} aria-hidden />{label}
              </Link>
            );
          })}
        </div>
      </nav>

      {sheet && <ItemSheet item={sheet} onClose={() => setSheet(null)} add={add} fly={fly} />}

      <Modal open={Boolean(conflict)} onClose={() => setConflict(null)} title="Start a new cart?">
        <p className="text-sm text-slate-600">{conflict?.message} Each order comes from one canteen, so your pickup stays in one place.</p>
        <div className="mt-5 grid grid-cols-2 gap-3">
          <Button variant="outline" onClick={() => setConflict(null)}>Keep my cart</Button>
          <Button onClick={async () => { const body = conflict?.body; setConflict(null); setSheet(null); await add({ ...body, replace: true }); }}>Start new cart</Button>
        </div>
      </Modal>

      <Modal open={bellOpen} onClose={() => setBellOpen(false)} title="Notifications">
        {inbox?.notifications.length ? (
          <ul className="-my-2 divide-y divide-slate-100">
            {inbox.notifications.map((n: any) => (
              <li key={n.id}>
                <Link href={n.orderId ? `/app/order/${n.orderId}` : "#"} onClick={() => setBellOpen(false)} className="block py-3">
                  <p className="text-sm font-semibold text-navy-900">{n.title}</p>
                  <p className="text-sm text-slate-600">{n.body}</p>
                  <p className="mt-0.5 text-xs text-slate-500">{dateTime(n.createdAt)}</p>
                </Link>
              </li>
            ))}
          </ul>
        ) : <p className="py-6 text-center text-sm text-slate-500">Order updates will show up here.</p>}
      </Modal>

      {toast && <Toast title={toast.title} body={toast.body} onClose={() => setToast(null)} />}
    </Ctx.Provider>
  );
}

function ItemSheet({ item, onClose, add, fly }: { item: any; onClose: () => void; add: (b: any) => Promise<boolean>; fly: (el: HTMLElement | null, src: string) => void }) {
  const photo = useRef<HTMLImageElement>(null);
  const [qty, setQty] = useState(1);
  const [picked, setPicked] = useState<string[]>([]);
  const [note, setNote] = useState("");
  const [error, setError] = useState<string | null>(null);
  const [busy, setBusy] = useState(false);
  const options = item.groups.flatMap((g: any) => g.options) as any[];
  const unit = item.price + options.filter((o) => picked.includes(o.id)).reduce((s, o) => s + o.priceDelta, 0);

  const choose = (group: any, id: string) =>
    setPicked((p) => {
      if (group.multi) return p.includes(id) ? p.filter((x) => x !== id) : [...p, id];
      const rest = p.filter((x) => !group.options.some((o: any) => o.id === x));
      return p.includes(id) ? rest : [...rest, id];
    });

  return (
    <Modal open onClose={onClose} title={item.name}>
      <img ref={photo} src={item.image.replace(/^\/food\/([^/]+)\.(jpg|png)$/, "/food/hd/$1.jpg")} alt={item.name} className="-mt-1 mb-4 h-44 w-full rounded-2xl object-cover" />
      <div className="flex items-start gap-2">
        <VegMark veg={item.isVeg} />
        <p className="text-sm text-slate-600">{item.description}</p>
      </div>
      <p className="mt-2 text-xs text-slate-500">From {item.canteenName} · {item.category}</p>

      {item.groups.map((group: any) => (
        <fieldset key={group.id} className="mt-5">
          <legend className="mb-2 text-sm font-semibold text-navy-900">{group.name} {group.required && <span className="font-normal text-slate-500">(required)</span>}</legend>
          <div className="flex flex-wrap gap-2">
            {group.options.map((o: any) => {
              const on = picked.includes(o.id);
              return (
                <button key={o.id} type="button" aria-pressed={on} onClick={() => choose(group, o.id)} className={`min-h-10 rounded-full border px-3.5 text-sm font-medium transition ${on ? "border-navy-900 bg-navy-900 text-white" : "border-slate-300 bg-white text-slate-700"}`}>
                  {o.name}{o.priceDelta > 0 && ` +${inr(o.priceDelta)}`}
                </button>
              );
            })}
          </div>
        </fieldset>
      ))}

      {item.allowInstructions && (
        <label className="mt-5 block">
          <span className="mb-2 block text-sm font-semibold text-navy-900">Special instructions</span>
          <input value={note} maxLength={200} onChange={(e) => setNote(e.target.value)} placeholder="e.g. no onions, less oil" className={inputClass} />
        </label>
      )}

      {error && <div className="mt-4"><ErrorNote>{error}</ErrorNote></div>}

      <div className="mt-6 flex items-center gap-3">
        <Stepper qty={qty} name={item.name} onChange={(q) => setQty(Math.max(1, q))} />
        <Button
          size="lg"
          className="flex-1"
          loading={busy}
          disabled={item.soldOut}
          onClick={async () => {
            setBusy(true);
            setError(null);
            try {
              if (await add({ itemId: item.id, qty, optionIds: picked, instructions: note.trim() || undefined })) {
                fly(photo.current, item.image);
                onClose();
              }
            } catch (e) {
              setError((e as Error).message);
            } finally {
              setBusy(false);
            }
          }}
        >
          {item.soldOut ? "Sold out" : `Add · ${inr(unit * qty)}`}
        </Button>
      </div>
    </Modal>
  );
}

export function Stepper({ qty, onChange, name, compact }: { qty: number; onChange: (q: number) => void; name: string; compact?: boolean }) {
  const size = compact ? "h-9 w-9" : "h-11 w-11";
  return (
    <div className="inline-flex items-center rounded-xl border border-slate-300 bg-white">
      <button type="button" aria-label={`Remove one ${name}`} onClick={() => onChange(qty - 1)} className={`${size} grid place-items-center text-navy-900`}><Minus className="h-4 w-4" aria-hidden /></button>
      <span aria-live="polite" className="w-6 text-center text-sm font-bold tabular-nums">{qty}</span>
      <button type="button" aria-label={`Add one ${name}`} onClick={() => onChange(qty + 1)} className={`${size} grid place-items-center text-navy-900`}><Plus className="h-4 w-4" aria-hidden /></button>
    </div>
  );
}

export function ItemCard({ item, showCanteen }: { item: any; showCanteen?: boolean }) {
  const { cart, setCart, favourites, toggleFavourite, openItem, quickAdd } = useCustomer();
  const photo = useRef<HTMLImageElement>(null);
  const lines = (cart?.lines ?? []).filter((l: any) => l.itemId === item.id);
  const inCart = lines.reduce((s: number, l: any) => s + l.qty, 0);
  const fav = favourites.includes(item.id);
  return (
    <motion.article
      initial={{ opacity: 0, y: 18 }}
      whileInView={{ opacity: 1, y: 0 }}
      viewport={{ once: true, margin: "0px 0px -40px 0px" }}
      whileHover={{ y: -3, boxShadow: "0 16px 30px -18px rgb(11 31 75 / 0.35)" }}
      transition={{ type: "spring", stiffness: 260, damping: 26 }}
      className={`group flex gap-3 rounded-2xl border border-slate-200/80 bg-white p-3 ${item.soldOut ? "opacity-70" : ""}`}
    >
      <button type="button" onClick={() => openItem(item)} aria-label={`View ${item.name}`} className="relative h-24 w-24 shrink-0 overflow-hidden rounded-xl bg-slate-100">
        <img ref={photo} src={item.image} alt="" loading="lazy" className={`h-full w-full object-cover transition duration-500 group-hover:scale-110 ${item.soldOut ? "grayscale" : ""}`} />
        {item.soldOut && <span className="absolute inset-x-0 bottom-0 bg-navy-950/80 py-0.5 text-center text-[11px] font-semibold text-white">Sold out</span>}
      </button>
      <div className="flex min-w-0 flex-1 flex-col">
        <div className="flex items-start gap-1.5">
          <span className="mt-0.5"><VegMark veg={item.isVeg} /></span>
          <button type="button" onClick={() => openItem(item)} className="min-w-0 flex-1 text-left font-semibold leading-snug text-navy-900">{item.name}</button>
          <button type="button" aria-pressed={fav} aria-label={fav ? `Remove ${item.name} from favourites` : `Add ${item.name} to favourites`} onClick={() => toggleFavourite(item.id)} className="-mt-2 -mr-2 grid h-10 w-10 shrink-0 place-items-center">
            <Heart className={`h-[18px] w-[18px] ${fav ? "fill-brand-500 text-brand-500" : "text-slate-400"}`} aria-hidden />
          </button>
        </div>
        <p className="line-clamp-2 text-xs text-slate-500">{showCanteen ? `${item.canteenName} · ${item.description}` : item.description}</p>
        <div className="mt-auto flex items-center justify-between pt-1.5">
          <span className="font-bold text-navy-900">{inr(item.price)}</span>
          {item.soldOut ? (
            <span className="text-xs font-semibold text-red-800">Unavailable</span>
          ) : inCart > 0 && lines.length === 1 ? (
            <Stepper compact qty={inCart} name={item.name} onChange={async (q) => setCart(await api("/api/cart", { body: { op: "setQty", lineId: lines[0].id, qty: q } }))} />
          ) : (
            <motion.span whileTap={{ scale: 0.88 }} className="inline-block">
              <Button size="sm" variant="outline" className="!border-navy-900 min-w-20" onClick={() => quickAdd(item, photo.current)}>{inCart > 0 ? `${inCart} added +` : "Add"}</Button>
            </motion.span>
          )}
        </div>
      </div>
    </motion.article>
  );
}
