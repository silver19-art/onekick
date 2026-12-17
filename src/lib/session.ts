import "server-only";
import { cookies, headers } from "next/headers";
const KEY = "onekick_id";
const UUID = /^[0-9a-f]{8}-[0-9a-f]{4}-4[0-9a-f]{3}-[89ab][0-9a-f]{3}-[0-9a-f]{12}$/;

/** The page on the public address is another site to this server, where cookies are unreliable, so it sends its id in a header. */
async function sentId() {
  const v = (await headers()).get("x-onekick-id");
  return v && UUID.test(v) ? v : null;
}
/** A random id, in a cookie on this address. No account, no personal data. */
export async function readId(): Promise<string | null> {
  const sent = await sentId();
  if (sent) return sent;
  const v = (await cookies()).get(KEY)?.value;
  return v && UUID.test(v) ? v : null;
}
export async function ensureId(): Promise<string> {
  const sent = await sentId();
  if (sent) return sent;
  const id = (await readId()) ?? crypto.randomUUID();
  (await cookies()).set(KEY, id, { httpOnly: true, sameSite: "lax", secure: process.env.NODE_ENV === "production", path: "/", maxAge: 400 * 86400 });
  return id;
}
