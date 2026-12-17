import { getStore } from "@/lib/db";
import { ensureId } from "@/lib/session";
import { ENDLESS_MAX } from "@/lib/rules";

const num = (n: unknown) => typeof n === "number" && Number.isFinite(n);
export async function POST(req: Request) {
  const s = getStore();
  if (!s) return Response.json({ error: "offline" }, { status: 503 });
  const b = await req.json().catch(() => null);
  if (!Number.isInteger(b?.run) || !Array.isArray(b?.kicks) || b.kicks.length > ENDLESS_MAX + 1 || !b.kicks.every((k: Record<string, unknown>) => k && num(k.aim) && num(k.power) && num(k.curve)))
    return Response.json({ error: "bad run" }, { status: 400 });
  try {
    const kicks = b.kicks.map((k: { aim: number; power: number; curve: number; late?: boolean }) => ({ aim: k.aim, power: k.power, curve: k.curve, late: k.late === true }));
    return Response.json(await (await s).endless(await ensureId(), b.run, kicks));
  } catch (e) {
    console.error("endless", e);
    return Response.json({ error: "unavailable" }, { status: 503 });
  }
}
