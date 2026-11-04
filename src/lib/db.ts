import fs from "node:fs";
import path from "node:path";
import type { AuditLog, Db } from "./types";
import { buildSeed } from "./seed";
import { istDateKey } from "./time";

const DB_VERSION = 5;
// Vercel can only write to /tmp, and each server copy has its own. Fine for a demo; real use needs a shared database.
const DB_FILE = process.env.AUF_DB_FILE ?? (process.env.VERCEL ? "/tmp/aufood-db.json" : path.join(process.cwd(), "data", "db.json"));

const g = globalThis as unknown as { __aufDb?: Db; __aufTimer?: NodeJS.Timeout };

function persistNow() {
  if (!g.__aufDb) return;
  fs.mkdirSync(path.dirname(DB_FILE), { recursive: true });
  const tmp = `${DB_FILE}.tmp`;
  fs.writeFileSync(tmp, JSON.stringify(g.__aufDb));
  fs.renameSync(tmp, DB_FILE);
}

/** A fresh demo seed keeps the secrets and any Paytm account a canteen connected itself. */
function reseed(previous?: Db) {
  const fresh = buildSeed(DB_VERSION, previous?.secrets);
  for (const canteen of fresh.canteens) {
    const kept = previous?.canteens?.find((c) => c.slug === canteen.slug)?.paytm;
    if (kept && !kept.mid.startsWith("AUFDEMO")) canteen.paytm = kept;
  }
  return fresh;
}

function load(): Db {
  let previous: Db | undefined;
  try {
    const parsed = JSON.parse(fs.readFileSync(DB_FILE, "utf8")) as Db;
    // A demo database from an earlier day would show stale "live" orders, so start fresh.
    if (parsed.version === DB_VERSION && parsed.seedDate === istDateKey()) return parsed;
    previous = parsed;
  } catch {
    // No database yet: fall through and seed one.
  }
  const fresh = reseed(previous);
  g.__aufDb = fresh;
  persistNow();
  return fresh;
}

export function db(): Db {
  return g.__aufDb ?? (g.__aufDb = load());
}

/** Call after any mutation. Writes are coalesced so bursts stay cheap. */
export function save() {
  if (g.__aufTimer) return;
  g.__aufTimer = setTimeout(() => {
    g.__aufTimer = undefined;
    persistNow();
  }, 500);
}

export function resetDb() {
  g.__aufDb = reseed(g.__aufDb);
  persistNow();
  return g.__aufDb;
}

export function audit(entry: Omit<AuditLog, "id" | "at">) {
  db().audit.push({ id: crypto.randomUUID(), at: new Date().toISOString(), ...entry });
  save();
}
