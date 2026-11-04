import { z } from "zod";
import { requireUser } from "@/lib/auth";
import { db } from "@/lib/db";
import { ApiError, rateLimit, route } from "@/lib/http";
import { createPendingOrder, sweepExpired } from "@/lib/orders";
import { startPayment } from "@/lib/payments";
import { orderView } from "@/lib/views";

export const GET = route(async () => {
  const user = await requireUser("customer");
  sweepExpired();
  return { orders: db().orders.filter((o) => o.customerId === user.id && o.status !== "payment_pending").reverse().slice(0, 50).map(orderView) };
});

// The request carries only a pickup choice: items, prices and totals all come from the server.
const schema = z.object({ pickup: z.string().max(40).default("asap") });

export const POST = route(async (req) => {
  const user = await requireUser("customer");
  rateLimit(req, "checkout", 20, 60_000, user.id);
  const { pickup } = schema.parse(await req.json());
  const order = createPendingOrder(user, pickup);
  // If Paytm is unreachable the order still exists, and the payment page offers "Try again".
  let paymentError: string | undefined;
  try {
    await startPayment(order);
  } catch (e) {
    if (!(e instanceof ApiError)) throw e;
    paymentError = e.message;
  }
  return { orderId: order.id, number: order.number, subtotal: order.subtotal, fee: order.fee, total: order.total, paymentError };
});
