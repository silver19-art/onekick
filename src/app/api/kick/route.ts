import { getStore } from "@/lib/db";
import { ensureId } from "@/lib/session";
import { dayKey } from "@/lib/rules";

export async function POST(req: Request) {
  const s = getStore();
  if (!s) return Response.json({ error: "offline" }, { status: 503 });
  const b = await req.json().catch(() => null);
  const nums = [b?.aim, b?.power, b?.curve];
  if (!nums.every((n) => typeof n === "number" && Number.isFinite(n))) return Response.json({ error: "bad kick" }, { status: 400 });
  const day = dayKey();
  // A kick released just before midnight may land just after it.
  const late = b.day === day - 1 && dayKey(Date.now() - 120_000) === b.day;
  if (b.day !== day && !late) return Response.json({ error: "wrong day" }, { status: 409 });
  try {
    const db = await s, id = await ensureId();
    const out = await db.kick(id, b.day, { aim: b.aim, power: b.power, curve: b.curve, late: b.late === true });
    const [recent, rank] = await Promise.all([db.recent(id, b.day), db.rank(id, b.day)]);
    return Response.json({ ...out, recent, rank });
  } catch (e) {
    console.error("kick", e);
    return Response.json({ error: "unavailable" }, { status: 503 });
  }
}
