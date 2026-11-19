import { accessToken, createMasked, deleteMasked, listMasked, setMaskedEnabled } from "@/lib/masked";

function json(data: unknown, status: number, setCookies: string[] = []) {
  const headers = new Headers({ "Cache-Control": "no-store" });
  for (const c of setCookies) headers.append("Set-Cookie", c);
  return Response.json(data, { status, headers });
}

async function run(req: Request, fn: (token: string) => Promise<unknown>) {
  const auth = await accessToken(req);
  if (!auth) return json({ error: "signed_out" }, 401);
  try {
    return json(await fn(auth.token), 200, auth.setCookies);
  } catch (e) {
    return json({ error: e instanceof Error ? e.message : String(e) }, 500, auth.setCookies);
  }
}

export const GET = (req: Request) => run(req, (t) => listMasked(t));

// Same-origin JSON only, so another site can't create or switch off addresses for you.
export async function POST(req: Request) {
  if (req.headers.get("content-type") !== "application/json") return json({ error: "bad_request" }, 400);
  const body = await req.json().catch(() => ({}));
  if (body.action === "create") return run(req, (t) => createMasked(t, String(body.label ?? "").trim()));
  if (body.action === "toggle" && typeof body.id === "string") {
    return run(req, (t) => setMaskedEnabled(t, body.id, body.enable === true).then(() => ({ ok: true })));
  }
  if (body.action === "delete" && typeof body.id === "string") {
    return run(req, (t) => deleteMasked(t, body.id).then(() => ({ ok: true })));
  }
  return json({ error: "bad_request" }, 400);
}
