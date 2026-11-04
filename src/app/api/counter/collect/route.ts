import { z } from "zod";
import { requireUser } from "@/lib/auth";
import { rateLimit, route } from "@/lib/http";
import { collectOrder } from "@/lib/orders";
import { orderView } from "@/lib/views";

const schema = z.object({ orderId: z.string().uuid(), method: z.enum(["qr", "token"]) });

export const POST = route(async (req) => {
  const staff = await requireUser("counter");
  rateLimit(req, "counter-collect", 120, 60_000, staff.id);
  const { orderId, method } = schema.parse(await req.json());
  return orderView(collectOrder(staff, orderId, method));
});
