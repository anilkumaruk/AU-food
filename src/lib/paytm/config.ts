import crypto from "node:crypto";
import type { Canteen, PaytmMerchant } from "../types";

// Kept free of db imports: the seed uses it to store demo merchant keys.

export type PaytmEnv = "mock" | "staging" | "production";

export function paytmEnv(): PaytmEnv {
  const env = process.env.PAYTM_ENV ?? "mock";
  if (env !== "mock" && env !== "staging" && env !== "production") throw new Error(`PAYTM_ENV must be mock, staging or production, not "${env}"`);
  return env;
}

// Hosts from paytmpayments.com/docs (Initiate Transaction, Process Transaction, Transaction Status).
const HOSTS: Record<Exclude<PaytmEnv, "mock">, string> = {
  staging: "https://securestage.paytmpayments.com",
  production: "https://secure.paytmpayments.com",
};

export function paytmHost() {
  const env = paytmEnv();
  return env === "mock" ? "mock://paytm" : (process.env.PAYTM_HOST ?? HOSTS[env]);
}

/** Public HTTPS address of this app. Paytm needs it for the callback URL. */
export const publicBaseUrl = () => process.env.PUBLIC_BASE_URL?.replace(/\/$/, "");

export const pollSeconds = () => Math.max(2, Number(process.env.PAYTM_POLL_SECONDS ?? 45));

// ---------------------------------------------------------------- merchant keys, encrypted at rest

function encryptionKey() {
  const hex = process.env.PAYTM_KEY_ENCRYPTION_KEY;
  if (hex) {
    const key = Buffer.from(hex, "hex");
    if (key.length !== 32) throw new Error("PAYTM_KEY_ENCRYPTION_KEY must be 64 hex characters (32 bytes)");
    return key;
  }
  if (paytmEnv() !== "mock") throw new Error("PAYTM_KEY_ENCRYPTION_KEY must be set when PAYTM_ENV is staging or production");
  // Mock mode only stores the public demo keys below, so a fixed development key is enough.
  return crypto.createHash("sha256").update("aufood-mock-only-encryption-key").digest();
}

export function encryptSecret(plain: string) {
  const iv = crypto.randomBytes(12);
  const cipher = crypto.createCipheriv("aes-256-gcm", encryptionKey(), iv);
  const data = Buffer.concat([cipher.update(plain, "utf8"), cipher.final()]);
  return ["v1", iv.toString("base64url"), cipher.getAuthTag().toString("base64url"), data.toString("base64url")].join(".");
}

export function decryptSecret(stored: string) {
  const [version, iv, tag, data] = stored.split(".");
  if (version !== "v1" || !iv || !tag || !data) throw new Error("Unknown key format");
  const decipher = crypto.createDecipheriv("aes-256-gcm", encryptionKey(), Buffer.from(iv, "base64url"));
  decipher.setAuthTag(Buffer.from(tag, "base64url"));
  return Buffer.concat([decipher.update(Buffer.from(data, "base64url")), decipher.final()]).toString("utf8");
}

export function merchantRecord(mid: string, website: string, key: string): PaytmMerchant {
  return { mid, website, keyEnc: encryptSecret(key), keyLast4: key.slice(-4), updatedAt: new Date().toISOString() };
}

export interface MerchantCreds {
  mid: string;
  website: string;
  key: string;
}

/** Decrypted credentials for server-side calls only. Never put the result in a response. */
export function merchantCreds(canteen: Canteen): MerchantCreds | null {
  if (!canteen.paytm) return null;
  try {
    return { mid: canteen.paytm.mid, website: canteen.paytm.website, key: decryptSecret(canteen.paytm.keyEnc) };
  } catch {
    // Encrypted with a different PAYTM_KEY_ENCRYPTION_KEY: the canteen must enter the key again.
    return null;
  }
}

// ---------------------------------------------------------------- demo merchants

/** Mock-mode merchant for a seeded canteen. Public on purpose so tests can sign webhooks. */
export function demoMerchant(slug: string) {
  const mid = `AUFDEMO${slug.replace(/[^a-z]/g, "").toUpperCase().slice(0, 8)}01`;
  const key = crypto.createHash("sha256").update(`aufood-mock-merchant:${slug}`).digest("base64url").slice(0, 16);
  return { mid, key, website: "DEFAULT" };
}

/** Which merchant a seeded canteen starts with in each environment. */
export function seedMerchant(slug: string): PaytmMerchant | undefined {
  const env = paytmEnv();
  if (env === "mock") {
    const m = demoMerchant(slug);
    return merchantRecord(m.mid, m.website, m.key);
  }
  // One Paytm staging test account can stand in for every canteen while testing.
  const { PAYTM_TEST_MID: mid, PAYTM_TEST_MERCHANT_KEY: key, PAYTM_TEST_WEBSITE: website } = process.env;
  if (env === "staging" && mid && key) return merchantRecord(mid, website ?? "WEBSTAGING", key);
  return undefined;
}
