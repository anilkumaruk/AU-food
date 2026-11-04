import { z } from "zod";
import { setSession, verifyPassword } from "@/lib/auth";
import { audit, db } from "@/lib/db";
import { ApiError, rateLimit, route } from "@/lib/http";
import { ROLE_SURFACE, SURFACE_HOME } from "@/lib/types";

const schema = z.object({ email: z.string().email("Enter a valid email").max(200), password: z.string().min(1).max(200) });

export const POST = route(async (req) => {
  rateLimit(req, "login", 10);
  const { email, password } = schema.parse(await req.json());
  const user = db().users.find((u) => u.email.toLowerCase() === email.toLowerCase());
  if (!user || !verifyPassword(password, user.passwordHash)) throw new ApiError(401, "Incorrect email or password.", "BAD_CREDENTIALS");
  if (!user.active) throw new ApiError(403, "This account has been suspended. Please contact AU Food support.", "SUSPENDED");
  await setSession(user, req.headers.get("x-forwarded-proto") === "https");
  audit({ actorId: user.id, actorName: user.name, action: "auth.login", entity: "user", entityId: user.id, canteenId: user.canteenId });
  return { home: SURFACE_HOME[ROLE_SURFACE[user.role]] };
});
