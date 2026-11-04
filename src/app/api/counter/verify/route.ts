import { z } from "zod";
import { requireUser } from "@/lib/auth";
import { db } from "@/lib/db";
import { ApiError, rateLimit, route } from "@/lib/http";
import { parseQr, pickupChecks } from "@/lib/orders";
import { istDateKey } from "@/lib/time";
import { ticketView } from "@/lib/views";

const schema = z.union([
  z.object({ qr: z.string().min(5).max(200) }),
  z.object({ token: z.string().trim().min(2).max(10) }),
]);

export const POST = route(async (req) => {
  const staff = await requireUser("counter");
  rateLimit(req, "counter-verify", 120, 60_000, staff.id);
  const body = schema.parse(await req.json());
  const store = db();
  let order;
  if ("qr" in body) {
    order = parseQr(body.qr);
  } else {
    const token = body.token.toUpperCase();
    order = store.orders.find((o) => o.canteenId === staff.canteenId && o.dateKey === istDateKey() && o.token === token);
    if (!order) throw new ApiError(404, `No order with token ${token} today.`, "NOT_FOUND");
  }
  const { checks, canCollect } = pickupChecks(staff, order);
  // A code from another canteen is reported as such, without revealing that order's contents.
  if (!checks.canteen) {
    const other = store.canteens.find((c) => c.id === order.canteenId);
    return { checks, canCollect: false, order: null, wrongCanteen: other?.name ?? "another canteen" };
  }
  return { checks, canCollect, order: ticketView(order, true), method: "qr" in body ? "qr" : "token" };
});
