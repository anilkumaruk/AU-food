"use client";

import { useEffect, useState } from "react";
import Link from "next/link";
import { useRouter } from "next/navigation";
import { ArrowLeft, Building2, Info, ShoppingBag, Trash2 } from "lucide-react";
import { Stepper, useCustomer } from "@/components/customer";
import { Button, Card, Empty, ErrorNote, Spinner, VegMark } from "@/components/ui";
import { api, clock, inr } from "@/lib/client";

export default function CartPage() {
  const { cart, setCart } = useCustomer();
  const router = useRouter();
  const [pickup, setPickup] = useState("asap");
  const [error, setError] = useState<string | null>(null);
  const [busy, setBusy] = useState(false);

  useEffect(() => {
    if (pickup !== "asap" && cart?.slots && !cart.slots.includes(pickup)) setPickup("asap");
  }, [cart, pickup]);

  if (!cart) return <Spinner label="Opening your cart" />;
  if (!cart.lines.length) {
    return <Empty icon={<ShoppingBag className="h-10 w-10" />} title="Your cart is empty" body="Pick a canteen and add something tasty." action={<Link href="/app"><Button>Browse canteens</Button></Link>} />;
  }

  const unavailable = cart.lines.some((l: any) => !l.available);

  const startCheckout = async () => {
    setBusy(true);
    setError(null);
    try {
      const { orderId } = await api("/api/orders", { body: { pickup } });
      router.push(`/app/pay/${orderId}`);
    } catch (e) {
      setError((e as Error).message);
      setBusy(false);
    }
  };

  return (
    <div className="space-y-4 px-4">
      <div className="flex items-center gap-2">
        <Link href={`/app/canteen/${cart.canteen.slug}`} aria-label="Back to menu" className="-ml-2 grid h-10 w-10 place-items-center rounded-full"><ArrowLeft className="h-5 w-5 text-navy-900" aria-hidden /></Link>
        <h1 className="text-2xl font-extrabold tracking-tight text-navy-900">Your cart</h1>
      </div>

      <Card className="flex items-center gap-3 p-3">
        <img src={cart.canteen.image} alt="" className="h-12 w-12 rounded-xl object-cover" />
        <div className="min-w-0 flex-1">
          <p className="flex items-center gap-1.5 text-xs text-slate-500"><Building2 className="h-3 w-3" aria-hidden />Pick up from</p>
          <p className="truncate font-bold text-navy-900">{cart.canteen.name}</p>
        </div>
        <Button size="sm" variant="ghost" onClick={async () => setCart(await api("/api/cart", { body: { op: "clear" } }))}><Trash2 className="h-4 w-4" aria-hidden />Clear</Button>
      </Card>

      <Card className="divide-y divide-slate-100">
        {cart.lines.map((l: any) => (
          <div key={l.id} className="flex gap-3 p-3">
            <img src={l.image} alt="" className={`h-14 w-14 rounded-xl object-cover ${l.available ? "" : "grayscale"}`} />
            <div className="min-w-0 flex-1">
              <p className="flex items-start gap-1.5 font-semibold leading-snug text-navy-900"><span className="mt-0.5"><VegMark veg={l.isVeg} /></span>{l.name}</p>
              {l.options.length > 0 && <p className="text-xs text-slate-500">{l.options.join(", ")}</p>}
              {l.instructions && <p className="text-xs text-slate-500">&ldquo;{l.instructions}&rdquo;</p>}
              {!l.available && <p className="text-xs font-semibold text-red-800">No longer available, please remove</p>}
              <div className="mt-2 flex items-center justify-between">
                <Stepper compact qty={l.qty} name={l.name} onChange={async (q) => setCart(await api("/api/cart", { body: { op: "setQty", lineId: l.id, qty: q } }))} />
                <span className="font-bold tabular-nums text-navy-900">{inr(l.lineTotal)}</span>
              </div>
            </div>
          </div>
        ))}
      </Card>

      <Card className="p-4">
        <label htmlFor="pickup" className="mb-2 block text-sm font-semibold text-navy-900">Pickup time</label>
        <select id="pickup" value={pickup} onChange={(e) => setPickup(e.target.value)} className="h-12 w-full rounded-xl border border-slate-300 bg-white px-3 font-medium text-navy-900">
          <option value="asap">As soon as possible (~{clock(cart.earliest)})</option>
          {cart.slots.map((s: string) => <option key={s} value={s}>{clock(s)}</option>)}
        </select>
      </Card>

      <Card className="space-y-2 p-4 text-sm">
        <div className="flex justify-between text-slate-600"><span>Food subtotal</span><span className="tabular-nums">{inr(cart.subtotal)}</span></div>
        <div className="flex justify-between text-slate-600">
          <span className="flex items-center gap-1">Convenience fee <span title="Charged once per successful order, not per item" className="inline-flex"><Info className="h-3.5 w-3.5" aria-label="Charged once per successful order, not per item" /></span></span>
          <span className="tabular-nums">{inr(cart.fee)}</span>
        </div>
        <div className="flex justify-between border-t border-slate-100 pt-2 text-base font-extrabold text-navy-900"><span>Total payable</span><span className="tabular-nums">{inr(cart.total)}</span></div>
        <p className="text-xs text-slate-500">The {inr(cart.fee)} fee is charged once per order and refunded if your order is cancelled or rejected.</p>
      </Card>

      {error && <ErrorNote>{error}</ErrorNote>}
      {cart.canteen.state !== "open" && <ErrorNote>{cart.canteen.name} isn&apos;t taking orders right now. Your cart will be here when it reopens.</ErrorNote>}

      <div className="sticky bottom-[76px] z-20 pb-1">
        <Button size="lg" variant="accent" className="w-full shadow-lg" loading={busy} disabled={unavailable || cart.canteen.state !== "open"} onClick={startCheckout}>Pay {inr(cart.total)} with UPI</Button>
      </div>

    </div>
  );
}
