import crypto from "node:crypto";
import { z } from "zod";
import { hashPassword, setSession } from "@/lib/auth";
import { audit, db, save } from "@/lib/db";
import { ApiError, rateLimit, route } from "@/lib/http";

const schema = z.object({
  name: z.string().trim().min(2, "Please enter your name").max(80),
  email: z.string().trim().toLowerCase().email("Enter a valid email").max(200),
  password: z.string().min(8, "Use at least 8 characters").max(200),
});

// Self-signup is limited to the university's own domain and always creates a student account.
export const POST = route(async (req) => {
  rateLimit(req, "register", 5);
  const { name, email, password } = schema.parse(await req.json());
  if (!/(^|\.|@)alliance\.edu\.in$/.test(email)) throw new ApiError(400, "Please use your Alliance University email (…alliance.edu.in).", "BAD_DOMAIN");
  const store = db();
  if (store.users.some((u) => u.email.toLowerCase() === email)) throw new ApiError(409, "An account with this email already exists.", "EMAIL_TAKEN");
  const user = { id: crypto.randomUUID(), name, email, role: "student" as const, active: true, passwordHash: hashPassword(password), createdAt: new Date().toISOString() };
  store.users.push(user);
  save();
  await setSession(user, req.headers.get("x-forwarded-proto") === "https");
  audit({ actorId: user.id, actorName: user.name, action: "auth.register", entity: "user", entityId: user.id });
  return { home: "/app" };
});
