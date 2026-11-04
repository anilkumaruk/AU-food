import crypto from "node:crypto";
import { cookies, headers } from "next/headers";
import { db } from "./db";
import { ApiError } from "./http";
import { ROLE_SURFACE, type Surface, type User } from "./types";

const SESSION_DAYS = 7;

// Each surface has its own session cookie, so a laptop can run the student app, kitchen
// screen and counter side by side, and a shared kitchen tablet never carries a personal login.
const cookieName = (surface: Surface) => `auf_${surface}`;

function sign(payload: string) {
  return crypto.createHmac("sha256", db().secrets.session).update(payload).digest("base64url");
}

function createToken(user: User) {
  const body = Buffer.from(
    JSON.stringify({ uid: user.id, s: ROLE_SURFACE[user.role], exp: Date.now() + SESSION_DAYS * 86_400_000 }),
  ).toString("base64url");
  return `${body}.${sign(body)}`;
}

function readToken(token: string | undefined, surface: Surface): User | null {
  if (!token) return null;
  const [body, sig] = token.split(".");
  if (!body || !sig) return null;
  const expected = Buffer.from(sign(body));
  const given = Buffer.from(sig);
  if (expected.length !== given.length || !crypto.timingSafeEqual(expected, given)) return null;
  try {
    const { uid, s, exp } = JSON.parse(Buffer.from(body, "base64url").toString());
    if (s !== surface || exp < Date.now()) return null;
    const user = db().users.find((u) => u.id === uid);
    if (!user || !user.active || ROLE_SURFACE[user.role] !== surface) return null;
    return user;
  } catch {
    return null;
  }
}

export async function setSession(user: User, secure: boolean) {
  const jar = await cookies();
  jar.set(cookieName(ROLE_SURFACE[user.role]), createToken(user), {
    httpOnly: true,
    sameSite: "lax",
    secure,
    path: "/",
    maxAge: SESSION_DAYS * 86_400,
  });
}

export async function clearSession(surface: Surface) {
  (await cookies()).delete(cookieName(surface));
}

export async function currentUser(surfaces: Surface[]): Promise<User | null> {
  const jar = await cookies();
  for (const surface of surfaces) {
    const user = readToken(jar.get(cookieName(surface))?.value, surface);
    if (user) return user;
  }
  return null;
}

/** The authorisation gate for every protected route: roles come from the database, never the client. */
export async function requireUser(...surfaces: Surface[]): Promise<User> {
  // Several surfaces can be signed in on one browser, so each screen says which one it is acting as.
  const wanted = (await headers()).get("x-auf-surface") as Surface | null;
  const user = await currentUser(wanted ? surfaces.filter((s) => s === wanted) : surfaces);
  if (!user) throw new ApiError(401, "Please sign in to continue.", "UNAUTHENTICATED");
  return user;
}

export function hashPassword(password: string, salt = crypto.randomBytes(16).toString("hex")) {
  return `${salt}:${crypto.scryptSync(password, salt, 32).toString("hex")}`;
}

export function verifyPassword(password: string, stored: string) {
  const [salt, hash] = stored.split(":");
  if (!salt || !hash) return false;
  const a = Buffer.from(hash, "hex");
  const b = crypto.scryptSync(password, salt, 32);
  return a.length === b.length && crypto.timingSafeEqual(a, b);
}
