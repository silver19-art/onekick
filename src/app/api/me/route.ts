import { getStore } from "@/lib/db";
import { readId } from "@/lib/session";
import { dayKey } from "@/lib/rules";

export async function GET() {
  const id = await readId();
  const s = getStore();
  if (!s) return Response.json({ online: false });
  try {
    const db = await s, day = dayKey();
    const [player, kick, stats] = await Promise.all([id ? db.player(id) : null, id ? db.kickOn(id, day) : null, db.stats(day)]);
    return Response.json({ online: true, day, player, kick, stats });
  } catch (e) {
    console.error("me", e);
    return Response.json({ error: "unavailable" }, { status: 503 });
  }
}
