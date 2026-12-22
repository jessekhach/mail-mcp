"use client";
import { useEffect, useState } from "react";

type Masked = { id: string; email: string; description: string | null; enable: boolean; createdAt: string };

async function api(body?: object) {
  const res = await fetch("/masked/api", body
    ? { method: "POST", headers: { "Content-Type": "application/json" }, body: JSON.stringify(body) }
    : { cache: "no-store" });
  const data = await res.json().catch(() => ({}));
  if (res.status === 401) throw new Error("signed_out");
  if (!res.ok) throw new Error(data.error ?? `HTTP ${res.status}`);
  return data;
}

export default function MaskedApp() {
  const [items, setItems] = useState<Masked[] | null>(null);
  const [signedOut, setSignedOut] = useState(false);
  const [label, setLabel] = useState("");
  const [busy, setBusy] = useState(false);
  const [made, setMade] = useState<string | null>(null);
  const [copied, setCopied] = useState<string | null>(null);
  const [error, setError] = useState("");

  const fail = (e: unknown) => {
    const m = e instanceof Error ? e.message : String(e);
    if (m === "signed_out") setSignedOut(true);
    else setError(m);
  };

  useEffect(() => {
    api().then((d) => setItems(d.items)).catch(fail);
  }, []);

  const copy = async (email: string) => {
    await navigator.clipboard.writeText(email).catch(() => {});
    setCopied(email);
    setTimeout(() => setCopied(null), 1500);
  };

  const create = async (e: React.FormEvent) => {
    e.preventDefault();
    setBusy(true); setError("");
    try {
      const m: Masked = await api({ action: "create", label });
      setItems((list) => [m, ...(list ?? [])]);
      setMade(m.email); setLabel("");
      copy(m.email);
    } catch (e) { fail(e); } finally { setBusy(false); }
  };

  const toggle = async (m: Masked) => {
    setItems((list) => list!.map((x) => (x.id === m.id ? { ...x, enable: !m.enable } : x)));
    try { await api({ action: "toggle", id: m.id, enable: !m.enable }); }
    catch (e) {
      setItems((list) => list!.map((x) => (x.id === m.id ? { ...x, enable: m.enable } : x)));
      fail(e);
    }
  };

  const remove = async (m: Masked) => {
    if (!confirm(`Delete ${m.email}? Mail to it will bounce and it can't be restored.`)) return;
    try {
      await api({ action: "delete", id: m.id });
      setItems((list) => list!.filter((x) => x.id !== m.id));
      if (made === m.email) setMade(null);
    } catch (e) { fail(e); }
  };

  if (signedOut) {
    return (
      <main className="center">
        <img src="/icon.png" alt="" width={64} height={64} />
        <h1>Masked email</h1>
        <p>Make a separate address for every site, and switch it off when it gets spammy.</p>
        <a className="primary" href="/masked/login">Sign in with your mail account</a>
      </main>
    );
  }

  return (
    <main>
      <header>
        <img src="/icon.png" alt="" />
        <h1>Masked email</h1>
        <form method="post" action="/masked/logout"><button className="link">Sign out</button></form>
      </header>

      <form className="new" onSubmit={create}>
        <input value={label} onChange={(e) => setLabel(e.target.value)} placeholder="What's it for? (optional)" aria-label="What's it for" />
        <button className="primary" disabled={busy || !items}>{busy ? "Making…" : "New"}</button>
      </form>
      {error && <p className="error">{error}</p>}

      {made && (
        <div className="made">
          <code>{made}</code>
          <button className="copy" onClick={() => copy(made)}>{copied === made ? "Copied" : "Copy"}</button>
        </div>
      )}

      {!items ? <p className="note">Loading…</p> : items.length === 0 ? (
        <p className="empty">No masked addresses yet.</p>
      ) : (
        <ul>
          {items.map((m) => (
            <li key={m.id} className={m.enable ? "" : "disabled"}>
              <div className="info">
                <div className="label">{m.description || m.email.split(".")[0]}</div>
                <div className="addr" onClick={() => copy(m.email)} title="Copy">{copied === m.email ? "Copied" : m.email}</div>
              </div>
              <div className="actions">
                <button className="switch" role="switch" aria-checked={m.enable} aria-label={m.enable ? "Turn off" : "Turn on"} onClick={() => toggle(m)} />
                <button className="delete" aria-label={`Delete ${m.email}`} title="Delete" onClick={() => remove(m)}>
                  <svg viewBox="0 0 24 24" width="20" height="20" aria-hidden="true"><path fill="currentColor" d="M9 3h6l1 2h4v2H4V5h4l1-2zm-3 6h12l-1 12H7L6 9zm4 2v8h2v-8h-2zm4 0v8h2v-8h-2z"/></svg>
                </button>
              </div>
            </li>
          ))}
        </ul>
      )}
    </main>
  );
}
