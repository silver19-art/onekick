import "server-only";
import { cookies } from "next/headers";
const KEY = "onekick_id";
const UUID = /^[0-9a-f]{8}-[0-9a-f]{4}-4[0-9a-f]{3}-[89ab][0-9a-f]{3}-[0-9a-f]{12}$/;

/** A random id in a cookie the page's own scripts cannot read. No account, no personal data. */
export async function readId(): Promise<string | null> {
  const v = (await cookies()).get(KEY)?.value;
  return v && UUID.test(v) ? v : null;
}
export async function ensureId(): Promise<string> {
  const id = (await readId()) ?? crypto.randomUUID();
  (await cookies()).set(KEY, id, { httpOnly: true, sameSite: "lax", secure: process.env.NODE_ENV === "production", path: "/", maxAge: 400 * 86400 });
  return id;
}
