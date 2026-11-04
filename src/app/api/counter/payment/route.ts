import { z } from "zod";
import { requireUser } from "@/lib/auth";
import { rateLimit, route } from "@/lib/http";
import { verifyUpiPayment } from "@/lib/payments";
import { orderView } from "@/lib/views";

const schema = z.object({ orderId: z.string().uuid(), received: z.boolean() });

// Direct UPI: the counter, the canteen admin or AU Food confirms a reported payment after seeing the money.
export const POST = route(async (req) => {
  const staff = await requireUser("counter", "admin", "super");
  rateLimit(req, "upi-verify", 120, 60_000, staff.id);
  const { orderId, received } = schema.parse(await req.json());
  return orderView(verifyUpiPayment(staff, orderId, received));
});
