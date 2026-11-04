import { db } from "./db";
import { canteenState, estimatedPrep, pickupSlots, priceLine } from "./orders";
import { daysAgo, istDateKey, istHour } from "./time";
import type { Canteen, FoodItem, Order, User } from "./types";

export function canteenView(c: Canteen) {
  const store = db();
  const menu = store.items.filter((i) => i.canteenId === c.id && i.enabled);
  const reviews = store.reviews.filter((r) => r.canteenId === c.id);
  return {
    id: c.id, slug: c.slug, name: c.name, tagline: c.tagline, image: c.image, openTime: c.openTime, closeTime: c.closeTime,
    state: canteenState(c), availableItems: menu.filter((i) => !i.soldOut).length, prepMinutes: estimatedPrep(c),
    rating: reviews.length ? Math.round((reviews.reduce((s, r) => s + r.rating, 0) / reviews.length) * 10) / 10 : null,
  };
}

export function itemView(i: FoodItem) {
  const store = db();
  const canteen = store.canteens.find((c) => c.id === i.canteenId);
  return {
    id: i.id, canteenId: i.canteenId, canteenName: canteen?.name ?? "", canteenSlug: canteen?.slug ?? "",
    categoryId: i.categoryId, category: store.categories.find((c) => c.id === i.categoryId)?.name ?? "",
    name: i.name, description: i.description, price: i.price, image: i.image, isVeg: i.isVeg, soldOut: i.soldOut,
    allowInstructions: i.allowInstructions, groups: i.groups, soldCount: i.soldCount,
  };
}

export function cartView(user: User) {
  const store = db();
  const cart = store.carts[user.id];
  const fee = store.settings.convenienceFee;
  if (!cart || cart.lines.length === 0) return { canteen: null, lines: [], subtotal: 0, fee, total: 0, slots: [], earliest: null, count: 0 };
  const canteen = store.canteens.find((c) => c.id === cart.canteenId)!;
  const lines = cart.lines.flatMap((l) => {
    const item = store.items.find((i) => i.id === l.itemId);
    if (!item) return [];
    const { unitPrice, chosen } = priceLine(item, l.optionIds);
    return [{ id: l.id, itemId: item.id, name: item.name, image: item.image, isVeg: item.isVeg, qty: l.qty, unitPrice, lineTotal: unitPrice * l.qty, options: chosen.map((o) => o.name), instructions: l.instructions, available: item.enabled && !item.soldOut }];
  });
  const subtotal = lines.reduce((s, l) => s + l.lineTotal, 0);
  const { slots, earliest } = pickupSlots(canteen);
  return { canteen: canteenView(canteen), lines, subtotal, fee, total: subtotal + fee, slots, earliest, count: lines.reduce((s, l) => s + l.qty, 0) };
}

export function orderView(o: Order) {
  const store = db();
  const canteen = store.canteens.find((c) => c.id === o.canteenId);
  const payment = [...store.payments].reverse().find((p) => p.orderId === o.id);
  return {
    id: o.id, number: o.number, status: o.status, token: o.token, lines: o.lines, subtotal: o.subtotal, fee: o.fee, total: o.total,
    pickupAt: o.pickupAt, prepMinutes: o.prepMinutes, createdAt: o.createdAt, placedAt: o.placedAt, readyAt: o.readyAt, collectedAt: o.collectedAt,
    collectMethod: o.collectMethod, rejectReason: o.rejectReason, cancelReason: o.cancelReason, history: o.history,
    canteen: canteen ? { name: canteen.name, slug: canteen.slug, image: canteen.image } : null,
    payment: payment ? { provider: payment.provider, status: payment.status, method: payment.method, submittedAt: payment.submittedAt, gatewayPaymentId: payment.gatewayPaymentId, gatewayOrderId: payment.gatewayOrderId, utr: payment.utr, capturedAt: payment.capturedAt, failureReason: payment.failureReason } : null,
  };
}

/** Kitchen tickets deliberately leave out who the customer is: staff need the food and the token. */
export function ticketView(o: Order, includeCustomer: boolean) {
  const view = orderView(o);
  const customer = includeCustomer ? db().users.find((u) => u.id === o.customerId) : undefined;
  return { ...view, customer: customer ? { name: customer.name, phone: customer.phone, role: customer.role } : undefined };
}

export const isSuccessful = (o: Order) => Boolean(o.placedAt) && !["cancelled", "rejected", "refund_pending", "refunded", "payment_pending"].includes(o.status);

export function todaySummary(canteenId?: string) {
  const today = istDateKey();
  const orders = db().orders.filter((o) => o.dateKey === today && o.placedAt && (!canteenId || o.canteenId === canteenId));
  const good = orders.filter(isSuccessful);
  return {
    orders: orders.length,
    pending: orders.filter((o) => o.status === "placed").length,
    preparing: orders.filter((o) => o.status === "accepted" || o.status === "preparing").length,
    ready: orders.filter((o) => o.status === "ready").length,
    completed: orders.filter((o) => o.status === "collected").length,
    revenue: good.reduce((s, o) => s + o.subtotal, 0),
    fees: good.reduce((s, o) => s + o.fee, 0),
    itemsSold: good.reduce((s, o) => s + o.lines.reduce((n, l) => n + l.qty, 0), 0),
  };
}

export function report(canteenId?: string) {
  const store = db();
  const orders = store.orders.filter((o) => o.placedAt && (!canteenId || o.canteenId === canteenId));
  const good = orders.filter(isSuccessful);
  const now = new Date();

  const byDay = new Map<string, { revenue: number; orders: number; fees: number }>();
  for (const o of good) {
    const b = byDay.get(o.dateKey) ?? { revenue: 0, orders: 0, fees: 0 };
    b.revenue += o.subtotal; b.orders += 1; b.fees += o.fee;
    byDay.set(o.dateKey, b);
  }
  const shortDate = (d: Date) => d.toLocaleDateString("en-IN", { timeZone: "Asia/Kolkata", day: "numeric", month: "short" });
  const sumDays = (from: number, to: number) => {
    const total = { revenue: 0, orders: 0, fees: 0 };
    for (let i = from; i >= to; i--) {
      const b = byDay.get(istDateKey(daysAgo(i, now)));
      if (b) { total.revenue += b.revenue; total.orders += b.orders; total.fees += b.fees; }
    }
    return total;
  };
  const daily = Array.from({ length: 14 }, (_, i) => {
    const d = daysAgo(13 - i, now);
    return { label: shortDate(d), ...sumDays(13 - i, 13 - i) };
  });
  const weekly = Array.from({ length: 8 }, (_, i) => {
    const end = (7 - i) * 7;
    return { label: `${shortDate(daysAgo(end + 6, now))}`, ...sumDays(end + 6, end) };
  });
  const monthKeys = [...new Set(good.map((o) => o.dateKey.slice(0, 7)))].sort().slice(-3);
  const monthly = monthKeys.map((key) => {
    const list = good.filter((o) => o.dateKey.startsWith(key));
    const label = new Date(`${key}-15T00:00:00Z`).toLocaleDateString("en-IN", { month: "long" });
    return { label, revenue: list.reduce((s, o) => s + o.subtotal, 0), orders: list.length, fees: list.reduce((s, o) => s + o.fee, 0) };
  });

  const counts = new Map<string, { name: string; qty: number; revenue: number; image: string }>();
  for (const o of good) for (const l of o.lines) {
    const entry = counts.get(l.itemId) ?? { name: l.name, qty: 0, revenue: 0, image: l.image };
    entry.qty += l.qty; entry.revenue += l.lineTotal;
    counts.set(l.itemId, entry);
  }
  const popular = [...counts.values()].sort((a, b) => b.qty - a.qty).slice(0, 8);

  const hours = Array.from({ length: 24 }, () => 0);
  for (const o of good) hours[istHour(new Date(o.placedAt as string))]++;
  const peakHours = hours.map((orders, hour) => ({ hour, label: `${hour % 12 || 12}${hour < 12 ? "am" : "pm"}`, orders })).filter((h) => h.hour >= 7 && h.hour <= 21);

  const notServed = orders.filter((o) => ["cancelled", "rejected", "refund_pending", "refunded"].includes(o.status));
  const methods = new Map<string, number>();
  for (const p of store.payments) if (p.status === "captured" && p.method) {
    if (!canteenId || orders.some((o) => o.id === p.orderId)) methods.set(p.method, (methods.get(p.method) ?? 0) + 1);
  }

  return {
    totals: {
      orders: good.length,
      revenue: good.reduce((s, o) => s + o.subtotal, 0),
      fees: good.reduce((s, o) => s + o.fee, 0),
      avgOrder: good.length ? Math.round(good.reduce((s, o) => s + o.subtotal, 0) / good.length) : 0,
      cancelled: notServed.length,
    },
    daily, weekly, monthly, popular, peakHours,
    methods: [...methods.entries()].map(([method, count]) => ({ method, count })).sort((a, b) => b.count - a.count),
    cancelledOrders: notServed.slice(-20).reverse().map((o) => ({ id: o.id, number: o.number, token: o.token, status: o.status, total: o.total, reason: o.rejectReason ?? o.cancelReason ?? "", at: o.createdAt })),
  };
}
