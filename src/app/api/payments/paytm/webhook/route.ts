import { NextResponse } from "next/server";
import { rateLimit, route } from "@/lib/http";
import { handleNotification, parseNotification } from "@/lib/payments";

// Paytm's S2S payment status notification. Set this URL as the Payment Status webhook in each canteen's
// Paytm dashboard. One URL serves every canteen: the ORDERID finds the order and its canteen's key.
export const POST = route(async (req) => {
  rateLimit(req, "paytm-webhook", 600);
  const params = parseNotification(await req.text(), req.headers.get("content-type"));
  const { result } = handleNotification(params, "webhook");
  return NextResponse.json({ status: result });
});
