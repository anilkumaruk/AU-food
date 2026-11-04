import crypto from "node:crypto";
import QRCode from "qrcode";
import { audit, db, save } from "./db";
import { publish } from "./events";
import { ApiError } from "./http";
import { addMinutes, hhmmToMinutes, istDateKey, istMinutes } from "./time";
import type { Canteen, Cart, FoodItem, Order, OrderLine, OrderStatus, Payment, Role, User } from "./types";
import { paymentProvider, upiPayee } from "./upi";


export const ACTIVE_STATUSES: OrderStatus[] = ["placed", "accepted", "preparing", "ready"];
const READY_DISPLAY_MINUTES = 120;

export const STATUS_COPY: Record<OrderStatus, { title: string; body: string }> = {
  payment_pending: { title: "Payment pending", body: "Complete payment to place your order." },
  placed: { title: "Order placed", body: "The canteen has received your order." },
  accepted: { title: "Order accepted", body: "The kitchen has accepted your order." },
  preparing: { title: "Now preparing", body: "Your food is being prepared." },
  ready: { title: "Ready for pickup!", body: "Show your QR code or token at the counter." },
  collected: { title: "Order collected", body: "Enjoy your meal!" },
  rejected: { title: "Order rejected", body: "The canteen could not take this order." },
  cancelled: { title: "Order cancelled", body: "This order has been cancelled." },
  refund_pending: { title: "Refund pending", body: "Your refund is being processed." },
  refunded: { title: "Refund completed", body: "Your money is on its way back to you." },
};

/** True while a direct UPI payment for the order has been reported and is waiting for staff. */
function reportedUpi(orderId: string) {
  const latest = [...db().payments].reverse().find((p) => p.orderId === orderId);
  return latest?.provider === "upi" && latest.status === "submitted";
}

// ---------------------------------------------------------------- canteen availability

export type CanteenState = "open" | "closed" | "paused" | "suspended";

export function canteenState(c: Canteen): CanteenState {
  const { settings } = db();
  if (c.suspended || !settings.platformOpen) return "suspended";
  if (c.paused) return "paused";
  if (settings.demoAlwaysOpen) return "open";
  const now = istMinutes();
  return now >= hhmmToMinutes(c.openTime) && now < hhmmToMinutes(c.closeTime) ? "open" : "closed";
}

/** Queue-aware estimate: base prep time plus a little for each order ahead. */
export function estimatedPrep(c: Canteen) {
  const queue = db().orders.filter(
    (o) => o.canteenId === c.id && (o.status === "placed" || o.status === "accepted" || o.status === "preparing"),
  ).length;
  return c.prepMinutes + Math.min(20, queue);
}

export function pickupSlots(c: Canteen, now = new Date()) {
  const earliest = addMinutes(now, estimatedPrep(c));
  const slots: string[] = [];
  const first = new Date(Math.ceil(earliest.getTime() / (10 * 60_000)) * (10 * 60_000));
  const { demoAlwaysOpen } = db().settings;
  const close = hhmmToMinutes(c.closeTime);
  for (let i = 0; i < 8; i++) {
    const slot = addMinutes(first, i * 10);
    if (!demoAlwaysOpen && istMinutes(slot) >= close) break;
    slots.push(slot.toISOString());
  }
  return { earliest: earliest.toISOString(), slots };
}

// ---------------------------------------------------------------- pricing (server is the only source of truth)

export function priceLine(item: FoodItem, optionIds: string[]) {
  const chosen = item.groups.flatMap((g) => g.options).filter((o) => optionIds.includes(o.id));
  const unitPrice = item.price + chosen.reduce((sum, o) => sum + o.priceDelta, 0);
  return { unitPrice, chosen };
}

export function validateOptions(item: FoodItem, optionIds: string[]) {
  for (const group of item.groups) {
    const picked = group.options.filter((o) => optionIds.includes(o.id));
    if (group.required && picked.length === 0) throw new ApiError(400, `Please choose ${group.name.toLowerCase()} for ${item.name}.`);
    if (!group.multi && picked.length > 1) throw new ApiError(400, `Choose only one ${group.name.toLowerCase()}.`);
  }
  const known = new Set(item.groups.flatMap((g) => g.options.map((o) => o.id)));
  if (optionIds.some((id) => !known.has(id))) throw new ApiError(400, "That customisation is not available.");
}

export function buildOrderLines(cart: Cart): { lines: OrderLine[]; subtotal: number } {
  const { items } = db();
  const lines = cart.lines.map((l): OrderLine => {
    const item = items.find((i) => i.id === l.itemId && i.canteenId === cart.canteenId);
    if (!item || !item.enabled) throw new ApiError(409, "An item in your cart is no longer on the menu.", "CART_STALE");
    if (item.soldOut) throw new ApiError(409, `${item.name} just sold out. Please remove it to continue.`, "CART_STALE");
    validateOptions(item, l.optionIds);
    const { unitPrice, chosen } = priceLine(item, l.optionIds);
    return {
      itemId: item.id,
      name: item.name,
      image: item.image,
      isVeg: item.isVeg,
      unitPrice,
      qty: l.qty,
      options: chosen.map((o) => ({ name: o.name, priceDelta: o.priceDelta })),
      instructions: l.instructions,
      lineTotal: unitPrice * l.qty,
    };
  });
  return { lines, subtotal: lines.reduce((sum, l) => sum + l.lineTotal, 0) };
}

// ---------------------------------------------------------------- order creation

function orderNumber() {
  const random = crypto.randomBytes(3).toString("hex").toUpperCase();
  return `AUF-${istDateKey().replaceAll("-", "").slice(2)}-${random}`;
}

export function createPendingOrder(user: User, pickup: string): Order {
  const store = db();
  const cart = store.carts[user.id];
  if (!cart || cart.lines.length === 0) throw new ApiError(400, "Your cart is empty.");
  const canteen = store.canteens.find((c) => c.id === cart.canteenId);
  if (!canteen) throw new ApiError(404, "Canteen not found.");
  const state = canteenState(canteen);
  if (state !== "open") {
    const reason = { closed: "is closed right now", paused: "has paused new orders for a few minutes", suspended: "is not available" };
    throw new ApiError(409, `${canteen.name} ${reason[state]}.`, "CANTEEN_UNAVAILABLE");
  }

  const { lines, subtotal } = buildOrderLines(cart);
  const now = new Date();
  const earliest = addMinutes(now, estimatedPrep(canteen));
  let pickupAt = earliest;
  if (pickup !== "asap") {
    pickupAt = new Date(pickup);
    if (Number.isNaN(pickupAt.getTime())) throw new ApiError(400, "Please choose a valid pickup time.");
    if (pickupAt.getTime() < earliest.getTime() - 5 * 60_000 || pickupAt.getTime() > addMinutes(now, 240).getTime()) {
      throw new ApiError(400, "That pickup time is no longer available.", "SLOT_UNAVAILABLE");
    }
    if (!store.settings.demoAlwaysOpen && istMinutes(pickupAt) >= hhmmToMinutes(canteen.closeTime)) {
      throw new ApiError(400, "That pickup time is after the canteen closes.", "SLOT_UNAVAILABLE");
    }
  }

  if (paymentProvider() === "paytm" && !canteen.paytm) throw new ApiError(409, `${canteen.name} hasn't connected its Paytm account yet.`, "NO_PAYTM");
  if (paymentProvider() === "upi" && !upiPayee()) throw new ApiError(409, "UPI payments aren't set up yet.", "NO_UPI");

  // Only one unpaid checkout per customer. If an older one is paid after all, it is refunded automatically.
  // A UPI payment the student has already reported is never abandoned: staff still have to check it.
  for (const old of store.orders) {
    if (old.customerId === user.id && old.status === "payment_pending" && !reportedUpi(old.id)) {
      setStatus(old, "cancelled", { note: "Replaced by a newer checkout" });
    }
  }

  const fee = store.settings.convenienceFee;
  const order: Order = {
    id: crypto.randomUUID(),
    number: orderNumber(),
    canteenId: canteen.id,
    customerId: user.id,
    customerName: user.name,
    status: "payment_pending",
    lines,
    subtotal,
    fee,
    total: subtotal + fee,
    dateKey: istDateKey(now),
    pickupAt: pickupAt.toISOString(),
    prepMinutes: canteen.prepMinutes,
    createdAt: now.toISOString(),
    history: [{ status: "payment_pending", at: now.toISOString() }],
  };
  store.orders.push(order);
  save();
  return order;
}

export function nextToken(canteen: Canteen, dateKey: string) {
  const store = db();
  const key = `${canteen.id}:${dateKey}`;
  const seq = (store.tokenSeq[key] ?? 100) + 1;
  store.tokenSeq[key] = seq;
  return `${canteen.tokenPrefix}${seq}`;
}

// ---------------------------------------------------------------- state machine

function setStatus(order: Order, status: OrderStatus, opts: { by?: string; note?: string } = {}) {
  const store = db();
  const at = new Date().toISOString();
  order.status = status;
  order.history.push({ status, at, by: opts.by, note: opts.note });
  if (status === "ready") order.readyAt = at;
  if (status === "collected") order.collectedAt = at;
  if (status !== "payment_pending") {
    const copy = STATUS_COPY[status];
    const canteen = store.canteens.find((c) => c.id === order.canteenId);
    const tokenText = order.token ? `Token ${order.token} · ` : "";
    store.notifications.push({
      id: crypto.randomUUID(),
      userId: order.customerId,
      orderId: order.id,
      title: copy.title,
      body: `${tokenText}${canteen?.name ?? "Canteen"}: ${opts.note ?? copy.body}`,
      read: false,
      createdAt: at,
    });
    publish({ type: "notification", customerId: order.customerId });
  }
  publish({ type: "order", canteenId: order.canteenId, customerId: order.customerId, orderId: order.id });
  save();
}

type StaffAction = "accept" | "start" | "ready" | "reject";

// Who may do what, and from which state. Collection has its own path in collectOrder().
const TRANSITIONS: Record<StaffAction, { from: OrderStatus[]; to: OrderStatus; roles: Role[] }> = {
  accept: { from: ["placed"], to: "accepted", roles: ["canteen_admin", "kitchen", "counter"] },
  start: { from: ["accepted"], to: "preparing", roles: ["canteen_admin", "kitchen"] },
  ready: { from: ["preparing"], to: "ready", roles: ["canteen_admin", "kitchen"] },
  reject: { from: ["placed", "accepted"], to: "rejected", roles: ["canteen_admin"] },
};

function assertCanteenAccess(user: User, order: Order) {
  if (user.role !== "super_admin" && user.canteenId !== order.canteenId) {
    throw new ApiError(403, "This order belongs to another canteen.", "WRONG_CANTEEN");
  }
}

export function staffTransition(user: User, orderId: string, action: StaffAction, opts: { reason?: string; prepMinutes?: number }) {
  const order = db().orders.find((o) => o.id === orderId);
  if (!order) throw new ApiError(404, "Order not found.");
  assertCanteenAccess(user, order);
  const rule = TRANSITIONS[action];
  if (!rule.roles.includes(user.role)) throw new ApiError(403, "Your role cannot perform this action.", "FORBIDDEN");
  if (!rule.from.includes(order.status)) {
    throw new ApiError(409, `This order is already ${STATUS_COPY[order.status].title.toLowerCase()}.`, "BAD_TRANSITION");
  }
  if (action === "reject") {
    if (!opts.reason?.trim()) throw new ApiError(400, "Please give a reason for rejecting this order.");
    order.rejectReason = opts.reason.trim();
    setStatus(order, "rejected", { by: user.name, note: order.rejectReason });
    openRefund(order, `Rejected by canteen: ${order.rejectReason}`, user.name);
  } else {
    if (action === "accept" && opts.prepMinutes) {
      order.prepMinutes = opts.prepMinutes;
      order.pickupAt = addMinutes(new Date(), opts.prepMinutes).toISOString();
    }
    setStatus(order, rule.to, { by: user.name });
  }
  audit({ actorId: user.id, actorName: user.name, action: `order.${action}`, entity: "order", entityId: order.id, detail: order.token, canteenId: order.canteenId });
  return order;
}

export function customerCancel(user: User, orderId: string) {
  const order = db().orders.find((o) => o.id === orderId && o.customerId === user.id);
  if (!order) throw new ApiError(404, "Order not found.");
  if (order.status === "payment_pending" && reportedUpi(order.id)) {
    throw new ApiError(409, "Your payment is being checked. You can cancel once it has been confirmed.", "BAD_TRANSITION");
  } else if (order.status === "payment_pending") {
    setStatus(order, "cancelled", { by: user.name, note: "Cancelled before payment" });
  } else if (order.status === "placed") {
    order.cancelReason = "Cancelled by customer before the kitchen accepted";
    setStatus(order, "cancelled", { by: user.name, note: order.cancelReason });
    openRefund(order, order.cancelReason, user.name);
  } else {
    throw new ApiError(409, "The kitchen has already started on this order, so it can no longer be cancelled.", "BAD_TRANSITION");
  }
  audit({ actorId: user.id, actorName: user.name, action: "order.cancel", entity: "order", entityId: order.id, canteenId: order.canteenId });
  return order;
}

// ---------------------------------------------------------------- refunds

/**
 * Refund policy: an order that never reaches the customer is refunded in full, convenience fee included.
 * Pass a payment to refund that one attempt, for example the second of two payments for an order that is still being cooked.
 */
export function openRefund(order: Order, reason: string, by: string, payment?: Payment) {
  const store = db();
  payment ??= store.payments.find((p) => p.orderId === order.id && p.status === "captured");
  if (!payment || payment.status !== "captured") return;
  if (store.refunds.some((r) => r.paymentId === payment.id)) return;
  store.refunds.push({
    id: crypto.randomUUID(),
    orderId: order.id,
    paymentId: payment.id,
    amount: payment.amountPaise / 100,
    status: "pending",
    reason,
    createdAt: new Date().toISOString(),
  });
  if (!ACTIVE_STATUSES.includes(order.status)) {
    setStatus(order, "refund_pending", { by, note: reason });
    return;
  }
  // The order itself carries on; only the extra payment goes back.
  store.notifications.push({
    id: crypto.randomUUID(), userId: order.customerId, orderId: order.id, title: "Refund on its way",
    body: `${order.number}: you paid twice, so ₹${payment.amountPaise / 100} will be refunded. Your order is unaffected.`, read: false, createdAt: new Date().toISOString(),
  });
  save();
  publish({ type: "notification", customerId: order.customerId });
}

export function processRefund(user: User, refundId: string) {
  const store = db();
  const refund = store.refunds.find((r) => r.id === refundId);
  if (!refund) throw new ApiError(404, "Refund not found.");
  if (refund.status === "processed") throw new ApiError(409, "This refund has already been processed.", "ALREADY_REFUNDED");
  const order = store.orders.find((o) => o.id === refund.orderId);
  const payment = store.payments.find((p) => p.id === refund.paymentId);
  refund.status = "processed";
  refund.processedAt = new Date().toISOString();
  refund.processedBy = user.name;
  if (payment) payment.status = "refunded";
  if (order?.status === "refund_pending") setStatus(order, "refunded", { by: user.name });
  audit({ actorId: user.id, actorName: user.name, action: "refund.process", entity: "refund", entityId: refund.id, detail: `₹${refund.amount}`, canteenId: order?.canteenId });
  return refund;
}

// ---------------------------------------------------------------- payment confirmation

/** Turns a checkout into a real order. Called only from settlePayment, once Paytm has confirmed the money. */
export function confirmPaidOrder(order: Order, payment: Payment, opts: { keepCart?: boolean } = {}) {
  const store = db();
  const canteen = store.canteens.find((c) => c.id === order.canteenId)!;
  order.token = nextToken(canteen, order.dateKey);
  order.placedAt = payment.capturedAt ?? new Date().toISOString();
  if (!opts.keepCart && store.carts[order.customerId]?.canteenId === order.canteenId) delete store.carts[order.customerId];
  for (const line of order.lines) {
    const item = store.items.find((i) => i.id === line.itemId);
    if (item) item.soldCount += line.qty;
  }
  setStatus(order, "placed");
  audit({
    actorName: "Paytm", action: "payment.captured", entity: "payment", entityId: payment.id,
    detail: `₹${payment.amountPaise / 100} · ${order.number} · TXNID ${payment.gatewayPaymentId ?? "—"} · UTR ${payment.utr ?? "—"} · via ${payment.confirmedVia ?? "—"}`, canteenId: order.canteenId,
  });
}

// ---------------------------------------------------------------- QR pickup

function qrSignature(orderId: string) {
  return crypto.createHmac("sha256", db().secrets.qr).update(orderId).digest("base64url").slice(0, 32);
}

export const qrPayload = (order: Order) => `AUF1.${order.id}.${qrSignature(order.id)}`;

export function qrDataUrl(order: Order) {
  return QRCode.toDataURL(qrPayload(order), { width: 420, margin: 1, errorCorrectionLevel: "M", color: { dark: "#0b1f4b", light: "#ffffff" } });
}

export function parseQr(payload: string): Order {
  const [version, orderId, sig] = payload.trim().split(".");
  if (version !== "AUF1" || !orderId || !sig) throw new ApiError(400, "This is not an AU Food pickup code.", "INVALID_QR");
  const expected = Buffer.from(qrSignature(orderId));
  const given = Buffer.from(sig);
  if (expected.length !== given.length || !crypto.timingSafeEqual(expected, given)) {
    throw new ApiError(400, "This pickup code failed verification and may be forged.", "INVALID_QR");
  }
  const order = db().orders.find((o) => o.id === orderId);
  if (!order) throw new ApiError(404, "No order matches this pickup code.", "INVALID_QR");
  return order;
}

export function pickupChecks(staff: User, order: Order) {
  const checks = {
    canteen: order.canteenId === staff.canteenId,
    paid: db().payments.some((p) => p.orderId === order.id && p.status === "captured"),
    ready: order.status === "ready" || order.status === "collected",
    notCollected: order.status !== "collected" && !order.collectedAt,
  };
  return { checks, canCollect: Object.values(checks).every(Boolean) };
}

export function collectOrder(staff: User, orderId: string, method: "qr" | "token") {
  const order = db().orders.find((o) => o.id === orderId);
  if (!order) throw new ApiError(404, "Order not found.");
  assertCanteenAccess(staff, order);
  if (order.status === "collected") {
    const when = order.collectedAt ? new Date(order.collectedAt).toLocaleTimeString("en-IN", { timeZone: "Asia/Kolkata", hour: "2-digit", minute: "2-digit" }) : "earlier";
    throw new ApiError(409, `Already collected at ${when}. Do not hand over again.`, "ALREADY_COLLECTED");
  }
  const { canCollect, checks } = pickupChecks(staff, order);
  if (!canCollect) {
    throw new ApiError(409, !checks.paid ? "Payment is not confirmed for this order." : "This order is not ready for pickup yet.", "NOT_READY");
  }
  order.collectedBy = staff.name;
  order.collectMethod = method;
  setStatus(order, "collected", { by: staff.name, note: undefined });
  audit({ actorId: staff.id, actorName: staff.name, action: `order.collect.${method}`, entity: "order", entityId: order.id, detail: order.token, canteenId: order.canteenId });
  return order;
}

// ---------------------------------------------------------------- housekeeping

/** Expires abandoned checkouts. Called from read paths and the live stream heartbeat. */
export function sweepExpired() {
  const store = db();
  const cutoff = Date.now() - store.settings.paymentWindowMinutes * 60_000;
  for (const order of store.orders) {
    // A payment Paytm confirms after this point is refunded automatically (see settlePayment).
    // A reported UPI payment waits for staff however long that takes, so real money is never orphaned.
    if (order.status === "payment_pending" && !reportedUpi(order.id) && new Date(order.createdAt).getTime() < cutoff) {
      setStatus(order, "cancelled", { note: "Payment window expired" });
    }
  }
}

export function displayBoard(canteen: Canteen) {
  const today = istDateKey();
  const cutoff = Date.now() - READY_DISPLAY_MINUTES * 60_000;
  const orders = db().orders.filter((o) => o.canteenId === canteen.id && o.dateKey === today && o.token);
  return {
    preparing: orders
      .filter((o) => o.status === "placed" || o.status === "accepted" || o.status === "preparing")
      .sort((a, b) => a.createdAt.localeCompare(b.createdAt))
      .map((o) => o.token as string),
    ready: orders
      .filter((o) => o.status === "ready" && new Date(o.readyAt ?? 0).getTime() >= cutoff)
      .sort((a, b) => (b.readyAt ?? "").localeCompare(a.readyAt ?? ""))
      .map((o) => ({ token: o.token as string, readyAt: o.readyAt as string })),
  };
}
