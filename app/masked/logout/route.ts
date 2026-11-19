import { clearCookies } from "@/lib/masked";

export function POST() {
  const headers = new Headers({ Location: "/masked" });
  for (const c of clearCookies) headers.append("Set-Cookie", c);
  return new Response(null, { status: 303, headers });
}
