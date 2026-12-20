import { getStore } from "@/lib/db";
import { ensureId, readId } from "@/lib/session";
import { dayKey } from "@/lib/rules";
import { isCode } from "@/lib/store";

/** Friends boards: a short code, shared as a link. No accounts. */
export async function GET() {
  const id = await readId(), s = getStore();
  if (!s) return Response.json({ error: "offline" }, { status: 503 });
  try {
    return Response.json({ crews: id ? await (await s).crews(id, dayKey()) : [] });
  } catch (e) {
    console.error("crew", e);
    return Response.json({ error: "unavailable" }, { status: 503 });
  }
}

export async function POST(req: Request) {
  const s = getStore();
  if (!s) return Response.json({ error: "offline" }, { status: 503 });
  const b = await req.json().catch(() => null);
  try {
    const db = await s, id = await ensureId();
    let code: string | null = null;
    if (b?.create === true) {
      code = await db.createCrew(id);
      if (!code) return Response.json({ error: "Couldn't start a board. Try again." }, { status: 503 });
    } else if (isCode(b?.join)) {
      if (!(await db.joinCrew(id, b.join))) return Response.json({ error: "That board is full or doesn't exist." }, { status: 404 });
      code = b.join;
    } else if (isCode(b?.leave)) {
      await db.leaveCrew(id, b.leave);
    } else return Response.json({ error: "bad request" }, { status: 400 });
    return Response.json({ code, crews: await db.crews(id, dayKey()) });
  } catch (e) {
    console.error("crew", e);
    return Response.json({ error: "unavailable" }, { status: 503 });
  }
}
