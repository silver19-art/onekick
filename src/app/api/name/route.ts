import { getStore } from "@/lib/db";
import { checkName } from "@/lib/names";
import { readId } from "@/lib/session";

export async function POST(req: Request) {
  const id = await readId();
  const s = getStore();
  if (!s || !id) return Response.json({ error: "Take today's kick first." }, { status: 400 });
  const r = checkName((await req.json().catch(() => null))?.name);
  if ("error" in r) return Response.json(r, { status: 400 });
  try {
    if (!(await (await s).rename(id, r.name))) return Response.json({ error: "Take today's kick first." }, { status: 400 });
    return Response.json(r);
  } catch (e) {
    console.error("name", e);
    return Response.json({ error: "Couldn't save that. Try again." }, { status: 503 });
  }
}
