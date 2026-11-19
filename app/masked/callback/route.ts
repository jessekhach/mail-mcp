import { exchangeCode, tokenCookies } from "@/lib/masked";

export async function GET(req: Request) {
  const tokens = await exchangeCode(req);
  if (!tokens) {
    return new Response("Sign-in failed or expired. Go back and try again.", { status: 400 });
  }
  const headers = new Headers({ Location: "/masked" });
  for (const c of [...tokenCookies(tokens), "masked_pkce=; Max-Age=0; Path=/masked; HttpOnly; Secure; SameSite=Lax"]) {
    headers.append("Set-Cookie", c);
  }
  return new Response(null, { status: 303, headers });
}
