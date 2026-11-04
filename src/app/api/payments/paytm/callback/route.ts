import { NextResponse, type NextRequest } from "next/server";
import { ApiError } from "@/lib/http";
import { handleNotification, parseNotification } from "@/lib/payments";
import { publicBaseUrl } from "@/lib/paytm/config";

// The callbackUrl given to Initiate Transaction. Paytm posts the result here when it redirects the
// browser. It is checked exactly like the webhook, then the student lands back on the payment page.
export async function POST(req: NextRequest) {
  let orderId: string | undefined;
  try {
    ({ orderId } = handleNotification(parseNotification(await req.text(), req.headers.get("content-type")), "callback"));
  } catch (e) {
    if (!(e instanceof ApiError)) console.error("[paytm callback]", e);
  }
  const base = publicBaseUrl() ?? req.nextUrl.origin;
  return NextResponse.redirect(`${base}${orderId ? `/app/pay/${orderId}` : "/app/orders"}`, 303);
}
