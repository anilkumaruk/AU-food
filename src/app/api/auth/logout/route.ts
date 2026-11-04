import { z } from "zod";
import { clearSession } from "@/lib/auth";
import { route } from "@/lib/http";

const schema = z.object({ surface: z.enum(["customer", "admin", "kitchen", "counter", "super"]) });

export const POST = route(async (req) => {
  const { surface } = schema.parse(await req.json());
  await clearSession(surface);
});
