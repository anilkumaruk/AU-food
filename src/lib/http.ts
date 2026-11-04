import { NextRequest, NextResponse } from "next/server";
import { ZodError } from "zod";

export class ApiError extends Error {
  constructor(public status: number, message: string, public code?: string) {
    super(message);
  }
}

type Ctx<P> = { params: Promise<P> };

export function route<P = Record<string, never>>(
  handler: (req: NextRequest, params: P) => Promise<unknown> | unknown,
) {
  return async (req: NextRequest, ctx: Ctx<P>) => {
    try {
      const result = await handler(req, ctx?.params ? await ctx.params : ({} as P));
      if (result instanceof Response) return result;
      return NextResponse.json(result ?? { ok: true });
    } catch (e) {
      if (e instanceof ApiError) {
        return NextResponse.json({ error: e.message, code: e.code }, { status: e.status });
      }
      if (e instanceof ZodError) {
        return NextResponse.json({ error: e.issues[0]?.message ?? "Invalid input", code: "VALIDATION" }, { status: 400 });
      }
      if (e instanceof SyntaxError) {
        return NextResponse.json({ error: "Malformed request body", code: "VALIDATION" }, { status: 400 });
      }
      console.error("[api]", req.method, req.nextUrl.pathname, e);
      return NextResponse.json({ error: "Something went wrong" }, { status: 500 });
    }
  };
}

const g = globalThis as unknown as { __aufRate?: Map<string, number[]> };
const hits = g.__aufRate ?? (g.__aufRate = new Map());

/** Sliding-window limiter keyed by caller and action. */
export function rateLimit(req: NextRequest, action: string, limit: number, windowMs = 60_000, subject?: string) {
  const who = subject ?? req.headers.get("x-forwarded-for")?.split(",")[0]?.trim() ?? "local";
  const key = `${action}:${who}`;
  const now = Date.now();
  const recent = (hits.get(key) ?? []).filter((t: number) => now - t < windowMs);
  if (recent.length >= limit) throw new ApiError(429, "Too many attempts. Please wait a moment and try again.", "RATE_LIMITED");
  recent.push(now);
  hits.set(key, recent);
}
