import { getStore } from "@/lib/db";
import { readId } from "@/lib/session";
import { dayKey } from "@/lib/rules";

export async function GET() {
  const id = await readId();
  const s = getStore();
  if (!s) return Response.json({ error: "offline" }, { status: 503 });
  try {
    return Response.json(await (await s).leaders(id, dayKey()));
  } catch (e) {
    console.error("leaderboard", e);
    return Response.json({ error: "unavailable" }, { status: 503 });
  }
}
