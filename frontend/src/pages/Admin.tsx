import { FormEvent, useEffect, useState } from "react";
import { Link } from "react-router-dom";
import { Empty, ErrorState, Loading, PageHeader, SevChip } from "../components/ui";
import { api, assetUrl, notifyReportsChanged, onReportsChanged, useAsync } from "../lib/api";
import type { Report } from "../lib/types";
import { SEVERITIES, ago, cap } from "../lib/util";

const KEY = "fg_admin_token";
type Tab = "pending" | "active" | "history";

export default function Admin() {
  const [token, setToken] = useState<string | null>(sessionStorage.getItem(KEY));
  const out = () => { sessionStorage.removeItem(KEY); setToken(null); };
  return (
    <>
      <PageHeader kicker="07 · Administration" title="Moderation desk">Review citizen submissions, verify or reject them, adjust severity and close resolved incidents. All actions are authorised by the server.</PageHeader>
      {token ? <Desk token={token} onLogout={out} /> : <Login onToken={(t) => { sessionStorage.setItem(KEY, t); setToken(t); }} />}
    </>
  );
}

function Login({ onToken }: { onToken: (t: string) => void }) {
  const health = useAsync(api.health, []);
  const [email, setEmail] = useState(""); const [pw, setPw] = useState(""); const [err, setErr] = useState<string | null>(null); const [busy, setBusy] = useState(false);
  const go = async (e: FormEvent) => {
    e.preventDefault(); setBusy(true); setErr(null);
    try { onToken((await api.login(email, pw)).token); } catch (x) { setErr((x as Error).message); } finally { setBusy(false); }
  };
  return (
    <form onSubmit={go} className="max-w-sm space-y-4">
      <label className="block"><span className="label">Email</span><input className="input mt-1" type="email" autoComplete="username" required value={email} onChange={(e) => setEmail(e.target.value)} /></label>
      <label className="block"><span className="label">Password</span><input className="input mt-1" type="password" autoComplete="current-password" required value={pw} onChange={(e) => setPw(e.target.value)} /></label>
      {err && <ErrorState message={err} />}
      <button className="btn btn-primary w-full" disabled={busy}>{busy ? "Signing in…" : "Sign in"}</button>
      {health.data?.storage === "local" && <p className="text-xs text-stone">Local demo mode: credentials are set in the server’s environment (see README).</p>}
    </form>
  );
}

function Desk({ token, onLogout }: { token: string; onLogout: () => void }) {
  const list = useAsync(() => api.adminReports(token), [token]);
  const [tab, setTab] = useState<Tab>("pending");
  const [busy, setBusy] = useState<string | null>(null);
  const [err, setErr] = useState<string | null>(null);
  const [actionMsg, setActionMsg] = useState<string | null>(null);

  useEffect(() => {
    return onReportsChanged(() => {
      list.reload();
    });
  }, [list]);

  if (list.error?.match(/expired|required/i)) { onLogout(); return null; }

  const act = async (r: Report, patch: { status?: string; severity?: string }) => {
    setBusy(r.id); setErr(null); setActionMsg(null);
    try {
      await api.adminUpdate(token, r.id, patch);
      notifyReportsChanged();
      list.reload();
    } catch (e) {
      setErr((e as Error).message);
    } finally {
      setBusy(null);
    }
  };

  const clearAll = async () => {
    if (!confirm("Are you sure you want to remove all reports? The map will have 0 reports.")) return;
    setBusy("global"); setErr(null);
    try {
      await api.adminClearAll(token);
      notifyReportsChanged();
      list.reload();
      setActionMsg("All reports cleared successfully. Overview and Live Map now show 0 reports.");
    } catch (e) {
      setErr((e as Error).message);
    } finally {
      setBusy(null);
    }
  };

  const seedDemo = async () => {
    setBusy("global"); setErr(null);
    try {
      await api.adminSeedDemo(token);
      notifyReportsChanged();
      list.reload();
      setActionMsg("Sample demonstration dataset loaded.");
    } catch (e) {
      setErr((e as Error).message);
    } finally {
      setBusy(null);
    }
  };

  const all = list.data?.reports ?? [];
  const rows = all.filter((r) => tab === "pending" ? r.effective_status === "pending" : tab === "active" ? r.effective_status === "verified" : true);
  const counts = { pending: all.filter((r) => r.effective_status === "pending").length, active: all.filter((r) => r.effective_status === "verified").length, history: all.length };

  return (
    <div>
      <div className="mb-4 flex flex-wrap items-center justify-between gap-3 border-b border-charcoal/15 pb-2">
        <div className="flex">
          {([["pending", "Review queue"], ["active", "Verified & live"], ["history", "All records"]] as [Tab, string][]).map(([k, l]) => (
            <button key={k} onClick={() => setTab(k)} className={`-mb-px border-b-2 px-4 py-2 text-[13px] ${tab === k ? "border-terracotta font-medium text-forest" : "border-transparent text-stone"}`}>{l} <span className="num text-xs">({counts[k]})</span></button>
          ))}
        </div>
        <div className="flex items-center gap-2">
          <button className="btn btn-sm btn-danger text-xs" disabled={busy != null} onClick={clearAll}>Clear all reports</button>
          <button className="btn btn-sm text-xs" disabled={busy != null} onClick={seedDemo}>Load demo samples</button>
          <button className="btn btn-sm text-xs" onClick={onLogout}>Sign out</button>
        </div>
      </div>
      {actionMsg && <div className="mb-3 rounded border border-forest/30 bg-forest/10 p-2.5 text-xs text-forest">{actionMsg}</div>}
      {err && <div className="mb-3"><ErrorState message={err} /></div>}
      {list.loading && !list.data && <Loading />}
      {list.error && <ErrorState message={list.error} onRetry={list.reload} />}
      {list.data && rows.length === 0 && <Empty title="Nothing here">{tab === "pending" ? "The review queue is clear." : "No records in this view."}</Empty>}
      <ul className="divide-y divide-charcoal/10 border-y border-charcoal/10">
        {rows.map((r) => (
          <li key={r.id} className="grid gap-3 py-3 md:grid-cols-[72px_1fr_auto] md:items-center">
            {r.photo_url ? <a href={assetUrl(r.photo_url)!} target="_blank" rel="noreferrer"><img src={assetUrl(r.photo_url)!} alt="Submitted" className="h-16 w-16 object-cover" /></a> : <div className="flex h-16 w-16 items-center justify-center bg-sage/25 text-center text-[10px] text-stone">No photo</div>}
            <div className="text-[13px]">
              <div className="flex flex-wrap items-center gap-3"><span className="font-medium">{r.category}</span><SevChip s={r.severity} />
                <span className="border border-charcoal/30 px-1.5 text-[10px] uppercase tracking-wider">{r.effective_status}</span>
                {r.is_demo && <span className="text-[10px] uppercase tracking-wider text-terracotta">Demonstration</span>}</div>
              <div className="text-stone">{r.location_label ?? "Unnamed"} · <Link to={`/map?focus=${r.id}`}>{r.lat.toFixed(4)}, {r.lng.toFixed(4)}</Link> · {ago(r.reported_at)}</div>
              {r.description && <div className="mt-0.5 text-charcoal/80">“{r.description}”</div>}
            </div>
            <div className="flex flex-wrap items-center gap-1.5">
              <select aria-label="Severity" className="input !w-auto !py-1 text-xs" value={r.severity} disabled={busy === r.id} onChange={(e) => act(r, { severity: e.target.value })}>
                {SEVERITIES.map((s) => <option key={s} value={s}>{cap(s)}</option>)}</select>
              {r.status !== "verified" && <button className="btn btn-sm" disabled={busy === r.id} onClick={() => act(r, { status: "verified" })}>Verify</button>}
              {r.status !== "rejected" && <button className="btn btn-sm btn-danger" disabled={busy === r.id} onClick={() => confirm("Reject this report as false or duplicate?") && act(r, { status: "rejected" })}>Reject</button>}
              {r.status !== "resolved" && r.status !== "rejected" && <button className="btn btn-sm" disabled={busy === r.id} onClick={() => act(r, { status: "resolved" })}>Resolve</button>}
              {(r.status === "rejected" || r.status === "resolved") && <button className="btn btn-sm" disabled={busy === r.id} onClick={() => act(r, { status: "pending" })}>Reopen</button>}
            </div>
          </li>
        ))}
      </ul>
    </div>
  );
}
