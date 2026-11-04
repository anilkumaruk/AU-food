import { z } from "zod";
import { requireUser } from "@/lib/auth";
import { db } from "@/lib/db";
import { route } from "@/lib/http";

const schema = z.enum(["customer", "admin", "kitchen", "counter", "super"]);

export const GET = route(async (req) => {
  const user = await requireUser(schema.parse(req.nextUrl.searchParams.get("surface")));
  const canteen = db().canteens.find((c) => c.id === user.canteenId);
  return {
    id: user.id, name: user.name, email: user.email, phone: user.phone, department: user.department, role: user.role,
    canteen: canteen ? { id: canteen.id, name: canteen.name, slug: canteen.slug, tokenPrefix: canteen.tokenPrefix } : null,
  };
});
