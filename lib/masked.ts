import { getPublicOrigin } from "mcp-handler";
import { getSession, call, JmapError } from "./jmap";
import { getCookie, upstreamEndpoints } from "./oauth";

// The masked email page signs in as its own OAuth client registered on the mail server
// (MASKED_CLIENT_ID), because managing masked addresses needs the server's "settings" scope,
// which the connector's metadata-document client isn't granted. Tokens live in HttpOnly
// cookies scoped to /masked; nothing is stored server side.

export const STALWART = ["urn:ietf:params:jmap:core", "urn:stalwart:jmap"];
const SCOPE = "offline_access urn:ietf:params:oauth:scope:mail urn:stalwart:oauth:scope:settings";
const COOKIE = "Path=/masked; HttpOnly; Secure; SameSite=Lax";

export type Masked = {
  id: string;
  email: string;
  description: string | null;
  forDomain: string | null;
  enable: boolean;
  createdAt: string;
};

export function clientId(): string {
  const id = process.env.MASKED_CLIENT_ID;
  if (!id) throw new Error("MASKED_CLIENT_ID is not set");
  return id;
}

export const callbackUrl = (req: Request) => `${getPublicOrigin(req)}/masked/callback`;

const b64url = (b: ArrayBuffer | Uint8Array) => Buffer.from(b as Uint8Array).toString("base64url");

export async function loginRedirect(req: Request): Promise<Response> {
  const verifier = b64url(crypto.getRandomValues(new Uint8Array(32)));
  const challenge = b64url(await crypto.subtle.digest("SHA-256", new TextEncoder().encode(verifier)));
  const state = crypto.randomUUID();
  const url = new URL((await upstreamEndpoints()).authorization_endpoint);
  url.search = new URLSearchParams({
    response_type: "code",
    client_id: clientId(),
    redirect_uri: callbackUrl(req),
    scope: SCOPE,
    code_challenge: challenge,
    code_challenge_method: "S256",
    state,
  }).toString();
  return new Response(null, {
    status: 303,
    headers: { Location: url.toString(), "Set-Cookie": `masked_pkce=${state}.${verifier}; Max-Age=900; ${COOKIE}` },
  });
}

type Tokens = { access_token: string; refresh_token?: string; expires_in?: number };

async function tokenRequest(body: Record<string, string>): Promise<Tokens | null> {
  const res = await fetch((await upstreamEndpoints()).token_endpoint, {
    method: "POST",
    headers: { "Content-Type": "application/x-www-form-urlencoded", Accept: "application/json" },
    body: new URLSearchParams({ client_id: clientId(), ...body }),
    cache: "no-store",
  });
  return res.ok ? res.json() : null;
}

export function tokenCookies(t: Tokens): string[] {
  const out = [`masked_at=${t.access_token}; Max-Age=${Math.max(60, (t.expires_in ?? 3600) - 60)}; ${COOKIE}`];
  if (t.refresh_token) out.push(`masked_rt=${t.refresh_token}; Max-Age=${60 * 60 * 24 * 180}; ${COOKIE}`);
  return out;
}

export const clearCookies = ["masked_at", "masked_rt", "masked_pkce"].map((n) => `${n}=; Max-Age=0; ${COOKIE}`);

export async function exchangeCode(req: Request): Promise<Tokens | null> {
  const p = new URL(req.url).searchParams;
  const [state, verifier] = (getCookie(req, "masked_pkce") ?? "").split(".");
  if (!state || !verifier || p.get("state") !== state || !p.get("code")) return null;
  return tokenRequest({
    grant_type: "authorization_code",
    code: p.get("code")!,
    code_verifier: verifier,
    redirect_uri: callbackUrl(req),
  });
}

/** The access token from the cookie, refreshed when it has expired. */
export async function accessToken(req: Request): Promise<{ token: string; setCookies: string[] } | null> {
  const at = getCookie(req, "masked_at");
  if (at) return { token: at, setCookies: [] };
  const rt = getCookie(req, "masked_rt");
  if (!rt) return null;
  const t = await tokenRequest({ grant_type: "refresh_token", refresh_token: rt });
  return t ? { token: t.access_token, setCookies: tokenCookies(t) } : null;
}

export async function maskedCall(token: string, method: string, args: Record<string, unknown>) {
  const session = await getSession(token);
  if (!session) throw new JmapError("Your sign-in expired");
  const out = await call(token, session, [[method, { accountId: session.accountId, ...args }, "m"]], STALWART);
  return { result: out.m, username: session.username };
}

export async function listMasked(token: string): Promise<{ items: Masked[]; username: string }> {
  const { result, username } = await maskedCall(token, "x:MaskedEmail/get", { ids: null });
  const items = (result.list as Masked[]).sort((a, b) => b.createdAt.localeCompare(a.createdAt));
  return { items, username };
}

/** Lowercase letters and digits only, so the address stays valid and readable. */
export const cleanPrefix = (v: unknown) =>
  String(v ?? "").toLowerCase().replace(/[^a-z0-9]/g, "").slice(0, 20);

export async function createMasked(token: string, label: string): Promise<Masked> {
  const prefix = cleanPrefix(label);
  const { result } = await maskedCall(token, "x:MaskedEmail/set", {
    create: { n: { ...(prefix ? { emailPrefix: prefix } : {}), ...(label ? { description: label.slice(0, 80) } : {}) } },
  });
  const made = result.created?.n;
  if (!made) throw new JmapError(`Could not create the address: ${JSON.stringify(result.notCreated?.n ?? {})}`);
  return { id: made.id, email: made.email, description: label || null, forDomain: null, enable: true, createdAt: new Date().toISOString() };
}

export async function deleteMasked(token: string, id: string): Promise<void> {
  const { result } = await maskedCall(token, "x:MaskedEmail/set", { destroy: [id] });
  if (result.notDestroyed?.[id]) throw new JmapError(`Could not delete: ${JSON.stringify(result.notDestroyed[id])}`);
}

export async function setMaskedEnabled(token: string, id: string, enable: boolean): Promise<void> {
  const { result } = await maskedCall(token, "x:MaskedEmail/set", { update: { [id]: { enable } } });
  if (result.notUpdated?.[id]) throw new JmapError(`Could not update: ${JSON.stringify(result.notUpdated[id])}`);
}
