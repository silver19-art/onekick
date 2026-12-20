import { getStore } from "@/lib/db";
import { ensureId } from "@/lib/session";
import { dayKey } from "@/lib/rules";
import { weekKey, weeklyMoment } from "@/lib/moments";

/** This week's moment and how everyone has done on it so far. */
export async function GET() {
  const s = getStore();
  if (!s) return Response.json({ error: "offline" }, { status: 503 });
  try {
    const day = dayKey();
    return Response.json({ id: weeklyMoment(day).id, stats: await (await s).momentStats(weekKey(day)) });
  } catch (e) {
    console.error("moment", e);
    return Response.json({ error: "unavailable" }, { status: 503 });
  }
}

const num = (n: unknown) => typeof n === "number" && Number.isFinite(n);
export async function POST(req: Request) {
  const s = getStore();
  if (!s) return Response.json({ error: "offline" }, { status: 503 });
  const b = await req.json().catch(() => null);
  const day = dayKey();
  if (!num(b?.aim) || !num(b?.power) || !num(b?.curve)) return Response.json({ error: "bad kick" }, { status: 400 });
  if (b.id !== weeklyMoment(day).id) return Response.json({ error: "not this week's moment" }, { status: 409 });
  try {
    return Response.json(await (await s).momentKick(await ensureId(), day, { aim: b.aim, power: b.power, curve: b.curve }));
  } catch (e) {
    console.error("moment", e);
    return Response.json({ error: "unavailable" }, { status: 503 });
  }
}
