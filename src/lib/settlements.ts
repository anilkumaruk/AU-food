import crypto from "node:crypto";
import { audit, db, save } from "./db";
import { ApiError } from "./http";
import { istDateKey } from "./time";
import type { Canteen, Order, User } from "./types";
import { isSuccessful } from "./views";

// Students pay each canteen directly through its own Paytm account, so the ₹5 platform fees sit with
// the canteen. These reports show what each canteen collected and what it owes AU Food. Fees are only
// due on successful orders: rejected, cancelled and refunded orders are refunded in full, fee included.
// Settlement is monthly; weekly figures are for checking along the way.

export type Cycle = "month" | "week";

const DAY = 86_400_000;
const utc = (key: string) => new Date(`${key}T00:00:00Z`);
const keyOf = (d: Date) => d.toISOString().slice(0, 10);

/** The period a calendar date (IST) falls in: "2026-11" for a month, the Monday's date for a week. */
export function periodKey(dateKey: string, cycle: Cycle) {
  if (cycle === "month") return dateKey.slice(0, 7);
  const d = utc(dateKey);
  return keyOf(new Date(d.getTime() - ((d.getUTCDay() + 6) % 7) * DAY));
}

export function periodRange(key: string, cycle: Cycle) {
  if (cycle === "month") {
    const [y, m] = key.split("-").map(Number);
    return { from: `${key}-01`, to: keyOf(new Date(Date.UTC(y, m, 0))) };
  }
  return { from: key, to: keyOf(new Date(utc(key).getTime() + 6 * DAY)) };
}

function periodLabel(key: string, cycle: Cycle) {
  const fmt = (d: string, opts: Intl.DateTimeFormatOptions) => utc(d).toLocaleDateString("en-IN", { timeZone: "UTC", ...opts });
  if (cycle === "month") return fmt(`${key}-01`, { month: "long", year: "numeric" });
  const { from, to } = periodRange(key, cycle);
  return `${fmt(from, { day: "numeric", month: "short" })} – ${fmt(to, { day: "numeric", month: "short", year: "numeric" })}`;
}

const NOT_SERVED = ["cancelled", "rejected", "refund_pending", "refunded"];

function figures(orders: Order[]) {
  const good = orders.filter(isSuccessful);
  const refunded = orders.filter((o) => o.placedAt && NOT_SERVED.includes(o.status));
  const foodSales = good.reduce((s, o) => s + o.subtotal, 0);
  const fees = good.reduce((s, o) => s + o.fee, 0);
  return {
    orders: good.length,
    foodSales,
    fees,
    collected: foodSales + fees,
    refundedOrders: refunded.length,
    refundedAmount: refunded.reduce((s, o) => s + o.total, 0),
  };
}

type Status = "in_progress" | "due" | "part_paid" | "settled" | "nothing_due";

function settlementFor(canteenId: string, month: string, fees: number, ended: boolean) {
  const records = db().settlements.filter((s) => s.canteenId === canteenId && s.month === month);
  const paid = records.reduce((s, r) => s + r.amount, 0);
  const balance = fees - paid;
  const status: Status = !ended ? "in_progress" : fees === 0 ? "nothing_due" : balance <= 0 ? "settled" : paid > 0 ? "part_paid" : "due";
  return { paid, balance, status, records: records.map((r) => ({ id: r.id, amount: r.amount, reference: r.reference, settledAt: r.settledAt, recordedBy: r.recordedBy })) };
}

/** Every period with orders, newest first, with one row per canteen. */
export function settlementReport(cycle: Cycle, canteenId?: string) {
  const store = db();
  const today = istDateKey();
  const canteens = store.canteens.filter((c) => !canteenId || c.id === canteenId);
  const placed = store.orders.filter((o) => o.placedAt && (!canteenId || o.canteenId === canteenId));
  const keys = [...new Set([periodKey(today, cycle), ...placed.map((o) => periodKey(o.dateKey, cycle))])].sort().reverse().slice(0, cycle === "month" ? 12 : 13);

  const periods = keys.map((key) => {
    const { from, to } = periodRange(key, cycle);
    const ended = to < today;
    const inPeriod = placed.filter((o) => o.dateKey >= from && o.dateKey <= to);
    const rows = canteens.map((c: Canteen) => {
      const f = figures(inPeriod.filter((o) => o.canteenId === c.id));
      return { canteenId: c.id, canteen: c.name, ...f, ...(cycle === "month" ? settlementFor(c.id, key, f.fees, ended) : {}) };
    });
    const sum = (k: "orders" | "foodSales" | "fees" | "collected" | "refundedOrders" | "refundedAmount") => rows.reduce((s, r) => s + r[k], 0);
    return {
      key, label: periodLabel(key, cycle), from, to, ended, rows,
      totals: {
        orders: sum("orders"), foodSales: sum("foodSales"), fees: sum("fees"), collected: sum("collected"),
        refundedOrders: sum("refundedOrders"), refundedAmount: sum("refundedAmount"),
        paid: rows.reduce((s, r) => s + ("paid" in r ? (r.paid as number) : 0), 0),
        balance: rows.reduce((s, r) => s + ("balance" in r ? (r.balance as number) : 0), 0),
      },
    };
  });

  // What is owed for finished months, across the whole history (not only the months listed).
  const months = [...new Set(placed.map((o) => o.dateKey.slice(0, 7)))].filter((m) => periodRange(m, "month").to < today);
  const outstanding = canteens.map((c) => ({
    canteenId: c.id,
    canteen: c.name,
    amount: months.reduce((s, m) => {
      const fees = figures(placed.filter((o) => o.canteenId === c.id && o.dateKey.startsWith(m))).fees;
      return s + Math.max(0, settlementFor(c.id, m, fees, true).balance);
    }, 0),
  }));

  return { cycle, periods, outstanding, outstandingTotal: outstanding.reduce((s, o) => s + o.amount, 0) };
}

/** The orders behind one canteen's figures for a period, so both sides can check the count line by line. */
export function settlementOrders(canteenId: string, key: string, cycle: Cycle) {
  const store = db();
  const { from, to } = periodRange(key, cycle);
  return store.orders
    .filter((o) => o.canteenId === canteenId && o.placedAt && o.dateKey >= from && o.dateKey <= to)
    .sort((a, b) => (a.placedAt ?? "").localeCompare(b.placedAt ?? ""))
    .map((o) => {
      const payment = store.payments.find((p) => p.orderId === o.id && (p.status === "captured" || p.status === "refunded"));
      const counted = isSuccessful(o);
      return {
        number: o.number, date: o.dateKey, placedAt: o.placedAt, token: o.token, status: o.status, counted,
        foodSales: counted ? o.subtotal : 0, fee: counted ? o.fee : 0, total: o.total,
        paytmTxnId: payment?.gatewayPaymentId ?? "", utr: payment?.utr ?? "",
      };
    });
}

export function recordSettlement(user: User, input: { canteenId: string; month: string; amount: number; reference: string }) {
  const store = db();
  const canteen = store.canteens.find((c) => c.id === input.canteenId);
  if (!canteen) throw new ApiError(404, "Canteen not found.");
  if (periodRange(input.month, "month").to >= istDateKey()) throw new ApiError(409, "This month isn't over yet. Settle it once it has ended.", "MONTH_OPEN");
  const fees = figures(store.orders.filter((o) => o.canteenId === canteen.id && o.placedAt && o.dateKey.startsWith(input.month))).fees;
  const { balance } = settlementFor(canteen.id, input.month, fees, true);
  if (balance <= 0) throw new ApiError(409, "This month is already fully settled.", "ALREADY_SETTLED");
  if (input.amount > balance) throw new ApiError(400, `That's more than the ₹${balance} still due for this month.`);
  const record = { id: crypto.randomUUID(), canteenId: canteen.id, month: input.month, amount: input.amount, reference: input.reference, settledAt: new Date().toISOString(), recordedBy: user.name };
  store.settlements.push(record);
  save();
  audit({ actorId: user.id, actorName: user.name, action: "settlement.record", entity: "settlement", entityId: record.id, detail: `${canteen.name} · ${periodLabel(input.month, "month")} · ₹${input.amount} · ${input.reference}`, canteenId: canteen.id });
  return record;
}

export function removeSettlement(user: User, id: string) {
  const store = db();
  const record = store.settlements.find((s) => s.id === id);
  if (!record) throw new ApiError(404, "Settlement not found.");
  store.settlements = store.settlements.filter((s) => s.id !== id);
  save();
  const canteen = store.canteens.find((c) => c.id === record.canteenId);
  audit({ actorId: user.id, actorName: user.name, action: "settlement.remove", entity: "settlement", entityId: id, detail: `${canteen?.name} · ${periodLabel(record.month, "month")} · ₹${record.amount} · ${record.reference}`, canteenId: record.canteenId });
}
