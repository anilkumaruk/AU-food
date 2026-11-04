import { z } from "zod";
import QRCode from "qrcode";
import { requireUser } from "@/lib/auth";
import { db, save } from "@/lib/db";
import { publish } from "@/lib/events";
import { ApiError, rateLimit, route } from "@/lib/http";
import { ACTIVE_STATUSES, customerCancel, qrDataUrl, sweepExpired } from "@/lib/orders";
import { latestPayment, payOrder, refreshPayment, submitUpiReference } from "@/lib/payments";
import { upiPayee } from "@/lib/upi";
import { paytmEnv, publicBaseUrl } from "@/lib/paytm/config";
import { orderView } from "@/lib/views";

export const GET = route<{ id: string }>(async (req, { id }) => {
  const user = await requireUser("customer");
  sweepExpired();
  const store = db();
  // Scoped to the owner, so other people's order IDs simply don't exist for this caller.
  const order = store.orders.find((o) => o.id === id && o.customerId === user.id);
  if (!order) throw new ApiError(404, "Order not found.");
  const review = store.reviews.find((r) => r.orderId === order.id);

  // While the payment page waits, each poll may ask Paytm directly (at most every 5 s per payment).
  // The result only ever comes from Paytm's signed reply, never from the UPI app.
  let payment = latestPayment(order.id);
  if (order.status === "payment_pending" && payment?.status === "created") {
    await refreshPayment(payment);
    payment = latestPayment(order.id);
  }

  let pay = null;
  if (order.status === "payment_pending") {
    const link = payment?.status === "created" ? payment.deepLink : undefined;
    // The simulated UPI app is a page on this site; a real Paytm link is already a full upi:// URL.
    const origin = publicBaseUrl() ?? `${req.headers.get("x-forwarded-proto") ?? "http"}://${req.headers.get("host")}`;
    const absolute = link?.startsWith("/") ? origin + link : link;
    const upi = payment?.provider === "upi" ? upiPayee() : null;
    pay = {
      mode: payment?.provider ?? "paytm",
      upiId: upi?.id ?? null,
      payeeName: upi?.name ?? null,
      demo: process.env.UPI_DEMO === "true",
      deepLink: link ?? null,
      qr: absolute ? await QRCode.toDataURL(absolute, { width: 420, margin: 1, color: { dark: "#0b1f4b", light: "#ffffff" } }) : null,
      expiresAt: new Date(new Date(order.createdAt).getTime() + store.settings.paymentWindowMinutes * 60_000).toISOString(),
      mock: paytmEnv() === "mock",
    };
  }
  return {
    pay,
    ...orderView(order),
    qr: order.token && ACTIVE_STATUSES.includes(order.status) ? await qrDataUrl(order) : null,
    review: review ? { rating: review.rating, comment: review.comment } : null,
    complaint: store.complaints.find((c) => c.orderId === order.id && c.customerId === user.id) ?? null,
  };
});

const schema = z.discriminatedUnion("op", [
  z.object({ op: z.literal("cancel") }),
  z.object({ op: z.literal("pay") }),
  z.object({ op: z.literal("utr"), utr: z.string().trim().max(24) }),
  z.object({ op: z.literal("review"), rating: z.number().int().min(1).max(5), comment: z.string().trim().max(300).optional() }),
  z.object({ op: z.literal("complaint"), subject: z.string().trim().min(3, "Add a short subject").max(100), message: z.string().trim().min(5, "Tell us what went wrong").max(1000) }),
]);

export const POST = route<{ id: string }>(async (req, { id }) => {
  const user = await requireUser("customer");
  rateLimit(req, "order-action", 20, 60_000, user.id);
  const body = schema.parse(await req.json());
  if (body.op === "cancel") return orderView(customerCancel(user, id));
  if (body.op === "utr") return submitUpiReference(user, id, body.utr.replace(/\s/g, ""));
  if (body.op === "pay") {
    const payment = await payOrder(user.id, id);
    return { deepLink: payment.deepLink };
  }

  const store = db();
  const order = store.orders.find((o) => o.id === id && o.customerId === user.id);
  if (!order) throw new ApiError(404, "Order not found.");
  if (body.op === "review") {
    if (order.status !== "collected") throw new ApiError(409, "You can rate an order once you've collected it.");
    if (store.reviews.some((r) => r.orderId === order.id)) throw new ApiError(409, "You've already rated this order.");
    store.reviews.push({ id: crypto.randomUUID(), orderId: order.id, canteenId: order.canteenId, customerId: user.id, rating: body.rating, comment: body.comment, createdAt: new Date().toISOString() });
  } else {
    store.complaints.push({ id: crypto.randomUUID(), orderId: order.id, canteenId: order.canteenId, customerId: user.id, customerName: user.name, subject: body.subject, message: body.message, status: "open", createdAt: new Date().toISOString() });
  }
  save();
  publish({ type: "order", canteenId: order.canteenId, customerId: user.id, orderId: order.id });
});
