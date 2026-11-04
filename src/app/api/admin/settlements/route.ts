import { z } from "zod";
import { requireUser } from "@/lib/auth";
import { route } from "@/lib/http";
import { settlementOrders, settlementReport } from "@/lib/settlements";

const query = z.object({
  cycle: z.enum(["month", "week"]).default("month"),
  period: z.string().regex(/^\d{4}-\d{2}(-\d{2})?$/).optional(),
});

// A canteen sees the same figures AU Food sees, for its own canteen only.
export const GET = route(async (req) => {
  const user = await requireUser("admin");
  const { cycle, period } = query.parse(Object.fromEntries(req.nextUrl.searchParams));
  if (period) return { orders: settlementOrders(user.canteenId as string, period, cycle) };
  return settlementReport(cycle, user.canteenId);
});
