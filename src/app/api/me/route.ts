import { getStore } from "@/lib/db";
import { readId } from "@/lib/session";
import { dayKey } from "@/lib/rules";

export async function GET() {
  const id = await readId();
  const s = getStore();
  if (!s) return Response.json({ online: false });
  try {
    const db = await s, day = dayKey();
    const [player, kick, stats, recent, rank] = await Promise.all([id ? db.player(id) : null, id ? db.kickOn(id, day) : null, db.stats(day), id ? db.recent(id, day) : [], id ? db.rank(id, day) : null]);
    return Response.json({ online: true, day, player, kick, stats, recent, rank });
  } catch (e) {
    console.error("me", e);
    return Response.json({ error: "unavailable" }, { status: 503 });
  }
}
