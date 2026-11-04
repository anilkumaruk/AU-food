import { z } from "zod";
import { db } from "@/lib/db";
import { ApiError, rateLimit, route } from "@/lib/http";
import { handleNotification } from "@/lib/payments";
import { paytmEnv } from "@/lib/paytm/config";
import { completeMockTxn, mockTxn } from "@/lib/paytm/mock";

// Backs the simulated UPI app. Exists only when PAYTM_ENV=mock.
function find(gatewayOrderId: string, token: string | null) {
  if (paytmEnv() !== "mock") throw new ApiError(404, "Not found");
  const txn = token ? mockTxn(gatewayOrderId, token) : null;
  if (!txn) throw new ApiError(404, "This payment link has expired.");
  const payment = db().payments.find((p) => p.gatewayOrderId === gatewayOrderId);
  const order = payment && db().orders.find((o) => o.id === payment.orderId);
  const canteen = order && db().canteens.find((c) => c.id === order.canteenId);
  return { txn, order, canteen };
}

export const GET = route<{ orderId: string }>(async (req, { orderId }) => {
  const { txn, order, canteen } = find(orderId, req.nextUrl.searchParams.get("t"));
  return { amount: txn.amount, payee: canteen?.name ?? "Canteen", reference: txn.orderId, status: txn.status, orderId: order?.id };
});

const schema = z.object({ t: z.string().max(64), outcome: z.enum(["success", "failure", "cancel", "success_no_webhook"]) });

export const POST = route<{ orderId: string }>(async (req, { orderId }) => {
  rateLimit(req, "paytm-mock", 60);
  const { t, outcome } = schema.parse(await req.json());
  const { txn, order } = find(orderId, t);
  if (txn.status !== "PENDING") throw new ApiError(409, "This payment is already finished.");
  const webhook = await completeMockTxn(txn, outcome);
  // Delivered through the real webhook handler, checksum and all.
  if (webhook) handleNotification(webhook, "webhook");
  return { orderId: order?.id, status: txn.status };
});
