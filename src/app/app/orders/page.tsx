"use client";

import Link from "next/link";
import { ChevronRight, Receipt } from "lucide-react";
import { Button, Empty, Spinner, StatusBadge } from "@/components/ui";
import { dateTime, inr, useData } from "@/lib/client";

export default function OrdersPage() {
  const { data } = useData("/api/orders", "customer");
  if (!data) return <Spinner label="Loading your orders" />;
  return (
    <div className="px-4">
      <h1 className="mb-3 text-2xl font-extrabold tracking-tight text-navy-900">Your orders</h1>
      {data.orders.length === 0 ? (
        <Empty icon={<Receipt className="h-10 w-10" />} title="No orders yet" body="Your first queue-free meal is a few taps away." action={<Link href="/app"><Button>Order food</Button></Link>} />
      ) : (
        <ul className="space-y-3">
          {data.orders.map((o: any) => (
            <li key={o.id}>
              <Link href={`/app/order/${o.id}`} className="flex items-center gap-3 rounded-2xl border border-slate-200/80 bg-white p-3 transition hover:shadow-sm">
                <img src={o.lines[0]?.image} alt="" className="h-14 w-14 rounded-xl object-cover" />
                <div className="min-w-0 flex-1">
                  <div className="flex items-center justify-between gap-2"><p className="truncate font-semibold text-navy-900">{o.canteen?.name}</p><span className="shrink-0 font-bold tabular-nums text-navy-900">{inr(o.total)}</span></div>
                  <p className="truncate text-xs text-slate-500">{o.lines.map((l: any) => `${l.qty} × ${l.name}`).join(", ")}</p>
                  <div className="mt-1.5 flex items-center justify-between gap-2"><StatusBadge status={o.status} /><span className="text-xs text-slate-500">{dateTime(o.createdAt)}</span></div>
                </div>
                <ChevronRight className="h-4 w-4 shrink-0 text-slate-400" aria-hidden />
              </Link>
            </li>
          ))}
        </ul>
      )}
    </div>
  );
}
