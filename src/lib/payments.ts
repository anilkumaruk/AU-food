import crypto from "node:crypto";
import { audit, db, save } from "./db";
import { publish } from "./events";
import { ApiError } from "./http";
import { confirmPaidOrder, openRefund, sweepExpired } from "./orders";
import { initiateTransaction, logPayment, PaytmError, processUpiIntent, transactionStatus, verifyChecksum, type PaytmTxnResult } from "./paytm/api";
import { merchantCreds, paytmEnv, pollSeconds, publicBaseUrl } from "./paytm/config";
import type { Order, Payment } from "./types";

const rupees = (paise: number) => (paise / 100).toFixed(2);

export const latestPayment = (orderId: string) => [...db().payments].reverse().find((p) => p.orderId === orderId);

// ---------------------------------------------------------------- starting a payment

const starting = new Set<string>();

/** Opens a Paytm UPI payment for the order on the canteen's own merchant account. The amount is the server's total. */
export async function startPayment(order: Order): Promise<Payment> {
  const store = db();
  const canteen = store.canteens.find((c) => c.id === order.canteenId);
  const creds = canteen && merchantCreds(canteen);
  if (!canteen || !creds) throw new ApiError(409, `${canteen?.name ?? "This canteen"} hasn't connected its Paytm account yet.`, "NO_PAYTM");
  if (starting.has(order.id)) throw new ApiError(409, "Payment is already being set up. Please wait a moment.", "PAYMENT_STARTING");
  starting.add(order.id);
  try {
    const attempt = store.payments.filter((p) => p.orderId === order.id).length + 1;
    const payment: Payment = {
      id: crypto.randomUUID(), orderId: order.id, gatewayOrderId: `${order.number}-${attempt}`, mid: creds.mid,
      amountPaise: order.total * 100, status: "created", method: "upi", createdAt: new Date().toISOString(),
    };
    store.payments.push(payment);
    save();
    try {
      const base = publicBaseUrl();
      const txnToken = await initiateTransaction(creds, {
        orderId: payment.gatewayOrderId, amount: rupees(payment.amountPaise), custId: order.customerId, canteenId: canteen.id,
        callbackUrl: base ? `${base}/api/payments/paytm/callback` : undefined,
      });
      payment.deepLink = await processUpiIntent(creds, { orderId: payment.gatewayOrderId, txnToken, canteenId: canteen.id });
      save();
      return payment;
    } catch (e) {
      if (!(e instanceof PaytmError)) throw e;
      payment.status = "failed";
      payment.failureReason = "Couldn't start the payment with Paytm.";
      save();
      throw new ApiError(502, "Couldn't start the payment with Paytm. Please try again.", "PAYTM_UNAVAILABLE");
    }
  } finally {
    starting.delete(order.id);
  }
}

/** The customer's "Pay" or "Try again". Reuses an attempt that is still open, so a double tap can't open two. */
export async function payOrder(customerId: string, orderId: string) {
  const order = db().orders.find((o) => o.id === orderId && o.customerId === customerId);
  if (!order) throw new ApiError(404, "Order not found.");
  if (order.status !== "payment_pending") throw new ApiError(409, "This order is no longer waiting for payment.", "BAD_TRANSITION");
  const current = latestPayment(order.id);
  if (current?.status === "created" && current.deepLink) return current;
  return startPayment(order);
}

// ---------------------------------------------------------------- applying Paytm's answer

export type SettleResult = "paid" | "failed" | "pending" | "duplicate" | "refunding" | "rejected";

/**
 * The only place a payment becomes real. Called from the webhook, the callback and the status check,
 * so it must be idempotent: whichever arrives second changes nothing.
 */
export function settlePayment(payment: Payment, r: PaytmTxnResult, via: NonNullable<Payment["confirmedVia"]>): SettleResult {
  const store = db();
  const order = store.orders.find((o) => o.id === payment.orderId);
  if (!order) return "rejected";
  const note = (action: string, detail: string) => audit({ actorName: "Paytm", action, entity: "payment", entityId: payment.id, detail: `${payment.gatewayOrderId} · ${detail}`, canteenId: order.canteenId });

  if (r.orderId !== payment.gatewayOrderId) return "rejected";
  if (r.status === "TXN_SUCCESS") {
    if (r.mid !== payment.mid) {
      note("payment.mid_mismatch", `expected MID ${payment.mid}, got ${r.mid} (${via})`);
      return "rejected";
    }
    if (payment.status === "captured" || payment.status === "refunded") {
      if (payment.gatewayPaymentId !== r.txnId) note("payment.duplicate_capture", `second TXNID ${r.txnId} needs checking with Paytm`);
      return "duplicate";
    }
    if (payment.amountMismatch) return "rejected";
    // The amount is compared with the server's own total, never anything the app sent.
    if (r.amount === undefined || Number(r.amount).toFixed(2) !== rupees(payment.amountPaise)) {
      payment.status = "failed";
      payment.amountMismatch = true;
      payment.failureReason = "Paytm reported a different amount. The canteen will check this payment.";
      save();
      note("payment.amount_mismatch", `expected ₹${rupees(payment.amountPaise)}, Paytm reported ₹${r.amount} (${via})`);
      publish({ type: "order", canteenId: order.canteenId, customerId: order.customerId, orderId: order.id });
      return "rejected";
    }
    payment.status = "captured";
    payment.gatewayPaymentId = r.txnId;
    payment.utr = r.bankTxnId || undefined;
    payment.method = (r.paymentMode ?? "upi").toLowerCase();
    payment.failureReason = undefined;
    payment.capturedAt = new Date().toISOString();
    payment.confirmedVia = via;
    payment.deepLink = undefined;
    const alreadyPaid = store.payments.some((p) => p.orderId === order.id && p.id !== payment.id && (p.status === "captured" || p.status === "refunded"));
    if (order.status === "payment_pending" && !alreadyPaid) {
      confirmPaidOrder(order, payment);
      return "paid";
    }
    // Paid after the order expired or was cancelled, or paid twice: the money goes back in full.
    const reason = alreadyPaid ? "Paid twice for the same order" : "Payment arrived after the order had closed";
    openRefund(order, reason, "Paytm", payment);
    note("payment.late_capture", `${reason}; refund opened`);
    return "refunding";
  }

  if (r.status === "TXN_FAILURE") {
    if (payment.status !== "created") return "duplicate";
    payment.status = "failed";
    payment.failureReason = r.message || "The payment didn't go through.";
    payment.deepLink = undefined;
    save();
    note("payment.failed", `${payment.failureReason} (${via})`);
    publish({ type: "order", canteenId: order.canteenId, customerId: order.customerId, orderId: order.id });
    return "failed";
  }
  return "pending";
}

// ---------------------------------------------------------------- webhook and callback

export function parseNotification(raw: string, contentType: string | null): Record<string, string> {
  if (contentType?.includes("application/json")) {
    const parsed = JSON.parse(raw);
    return Object.fromEntries(Object.entries(parsed).filter(([, v]) => v !== null && typeof v !== "object").map(([k, v]) => [k, String(v)]));
  }
  return Object.fromEntries(new URLSearchParams(raw));
}

/** Handles Paytm's S2S payment status notification (or the browser callback, which carries the same fields). */
export function handleNotification(params: Record<string, string>, via: "webhook" | "callback") {
  const store = db();
  const gatewayOrderId = params.ORDERID;
  const payment = gatewayOrderId ? store.payments.find((p) => p.gatewayOrderId === gatewayOrderId) : undefined;
  const order = payment && store.orders.find((o) => o.id === payment.orderId);
  const canteen = order && store.canteens.find((c) => c.id === order.canteenId);
  const base = { kind: via, direction: "in" as const, gatewayOrderId, canteenId: canteen?.id };
  if (!payment || !order || !canteen) {
    logPayment({ ...base, ok: false, summary: "Unknown ORDERID; ignored", data: params });
    return { result: "ignored" as const, orderId: undefined };
  }
  const creds = merchantCreds(canteen);
  if (!creds || params.MID !== payment.mid || creds.mid !== payment.mid) {
    logPayment({ ...base, ok: false, summary: `MID ${params.MID} doesn't match this canteen; ignored`, data: params });
    audit({ actorName: "Paytm", action: "payment.mid_mismatch", entity: "payment", entityId: payment.id, detail: `${via} for ${gatewayOrderId} carried MID ${params.MID}`, canteenId: canteen.id });
    throw new ApiError(400, "MID mismatch", "BAD_MID");
  }
  const { CHECKSUMHASH, ...fields } = params;
  if (!verifyChecksum(fields, creds.key, CHECKSUMHASH)) {
    logPayment({ ...base, ok: false, summary: "Checksum did not verify; rejected", data: params });
    audit({ actorName: "Paytm", action: "payment.bad_checksum", entity: "payment", entityId: payment.id, detail: `${via} for ${gatewayOrderId}`, canteenId: canteen.id });
    throw new ApiError(400, "Invalid checksum", "BAD_SIGNATURE");
  }
  if (params.CURRENCY && params.CURRENCY !== "INR") throw new ApiError(400, "Unexpected currency", "BAD_CURRENCY");
  const result = settlePayment(payment, {
    status: params.STATUS, mid: params.MID, orderId: params.ORDERID, txnId: params.TXNID, bankTxnId: params.BANKTXNID,
    amount: params.TXNAMOUNT, paymentMode: params.PAYMENTMODE, message: params.RESPMSG,
  }, via);
  logPayment({ ...base, ok: result !== "rejected", summary: `${params.STATUS} → ${result}`, data: params });
  return { result, orderId: order.id };
}

// ---------------------------------------------------------------- status checks (the backup to the webhook)

/** Asks Paytm for the latest status. Spaced out per payment, so a page polling every few seconds can't flood Paytm. */
export async function refreshPayment(payment: Payment, minGapMs = 5_000) {
  if (payment.status !== "created" || !payment.deepLink) return;
  if (payment.lastCheckedAt && Date.now() - new Date(payment.lastCheckedAt).getTime() < minGapMs) return;
  payment.lastCheckedAt = new Date().toISOString();
  const order = db().orders.find((o) => o.id === payment.orderId);
  const canteen = order && db().canteens.find((c) => c.id === order.canteenId);
  const creds = canteen && merchantCreds(canteen);
  if (!creds || creds.mid !== payment.mid) return;
  try {
    const r = await transactionStatus(creds, { orderId: payment.gatewayOrderId, canteenId: canteen.id });
    if (r) settlePayment(payment, r, "status_check");
  } catch (e) {
    if (!(e instanceof PaytmError)) throw e;
  }
}

/** How long after the order's window we keep asking Paytm, so a payment made at the last second still lands. */
const LATE_GRACE_MS = 15 * 60_000;

export async function pollPendingPayments() {
  const store = db();
  const windowMs = store.settings.paymentWindowMinutes * 60_000;
  const open = store.payments.filter((p) => p.status === "created");
  for (const payment of open) {
    const age = Date.now() - new Date(payment.createdAt).getTime();
    if (age > windowMs + LATE_GRACE_MS) {
      payment.status = "failed";
      payment.failureReason = "Payment window closed";
      payment.deepLink = undefined;
      save();
      continue;
    }
    await refreshPayment(payment, 0);
  }
  sweepExpired();
}

const g = globalThis as unknown as { __aufPoller?: NodeJS.Timeout };

export function startPaymentPoller() {
  if (g.__aufPoller) return;
  let running = false;
  g.__aufPoller = setInterval(() => {
    if (running) return;
    running = true;
    pollPendingPayments().catch((e) => console.error("[paytm poller]", e)).finally(() => { running = false; });
  }, pollSeconds() * 1000);
  g.__aufPoller.unref?.();
  console.log(`[paytm] ${paytmEnv()} mode; checking unpaid orders every ${pollSeconds()}s`);
}

/** Demo only: records a paid order without Paytm, for the super admin's lunch-rush button. */
export function recordDemoPayment(order: Order) {
  const canteen = db().canteens.find((c) => c.id === order.canteenId);
  const payment: Payment = {
    id: crypto.randomUUID(), orderId: order.id, gatewayOrderId: `${order.number}-1`, mid: canteen?.paytm?.mid ?? "DEMO",
    amountPaise: order.total * 100, status: "captured", method: "upi", createdAt: new Date().toISOString(),
    gatewayPaymentId: `DEMO${Date.now()}${crypto.randomInt(1e5, 1e6)}`, utr: String(crypto.randomInt(100000, 999999)) + String(crypto.randomInt(100000, 999999)),
    confirmedVia: "webhook",
  };
  db().payments.push(payment);
  confirmPaidOrder(order, payment);
}
