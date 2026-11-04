import { NextResponse } from "next/server";
import { z } from "zod";
import { setSession } from "@/lib/auth";
import { db } from "@/lib/db";
import { ApiError, route } from "@/lib/http";
import { ROLE_SURFACE, SURFACE_HOME } from "@/lib/types";

const schema = z.object({
  as: z.enum(["student", "faculty", "admin", "kitchen", "counter", "super"]),
  canteen: z.string().max(40).optional(),
});

// One-click sign-in for the pitch. Turn it off with DEMO_MODE=false on any real deployment.
export const GET = route(async (req) => {
  if (process.env.DEMO_MODE === "false") throw new ApiError(404, "Not found");
  const { as, canteen } = schema.parse(Object.fromEntries(req.nextUrl.searchParams));
  const slug = canteen ?? "aromos";
  const email = as === "student" || as === "faculty" ? `${as}@alliance.edu.in` : as === "super" ? "super@aufood.demo" : `${slug}.${as}@aufood.demo`;
  const user = db().users.find((u) => u.email === email);
  if (!user) throw new ApiError(404, "Demo account not found");
  await setSession(user, req.headers.get("x-forwarded-proto") === "https");
  const location = SURFACE_HOME[ROLE_SURFACE[user.role]];
  const res = new NextResponse(null, { status: 303, headers: { Location: location } });
  return res;
});
