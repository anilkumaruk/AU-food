import { z } from "zod";
import { requireUser } from "@/lib/auth";
import { rateLimit, route } from "@/lib/http";
import { staffTransition } from "@/lib/orders";
import { orderView } from "@/lib/views";

const schema = z.object({
  action: z.enum(["accept", "start", "ready", "reject"]),
  reason: z.string().trim().max(200).optional(),
  prepMinutes: z.number().int().min(1).max(180).optional(),
});

export const POST = route<{ id: string }>(async (req, { id }) => {
  const user = await requireUser("admin", "kitchen", "counter");
  rateLimit(req, "staff-action", 240, 60_000, user.id);
  const { action, reason, prepMinutes } = schema.parse(await req.json());
  return orderView(staffTransition(user, id, action, { reason, prepMinutes }));
});
