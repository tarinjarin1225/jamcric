"use client";

import { useEffect, useState } from "react";
import { useRouter } from "next/navigation";
import { createClient } from "@/lib/supabase/client";

export type AdminUser = {
  id: string; email: string; name: string; planName: string; isActive: boolean;
  subscriptionExpiresAt: string | null; createdAt: string | null;
};
export type MonitoredMatch = {
  id: string; createdBy: string | null; status: string; venue: string | null;
  matchDate: string | null; teamA: string; teamB: string;
};
type Props = { initialUsers: AdminUser[]; matches: MonitoredMatch[] };
type Filter = "all" | "active" | "suspended" | "expired";

function expired(expiry: string | null) { return Boolean(expiry && new Date(expiry).getTime() < Date.now()); }
function stateOf(user: AdminUser) { return !user.isActive ? "Suspended" : expired(user.subscriptionExpiresAt) ? "Expired" : "Active"; }
function dateLabel(value: string | null) { return value ? new Intl.DateTimeFormat(undefined, { dateStyle: "medium" }).format(new Date(value)) : "No expiry"; }

export default function AdminDashboard({ initialUsers, matches }: Props) {
  const router = useRouter();
  const [users, setUsers] = useState(initialUsers);
  const [filter, setFilter] = useState<Filter>("all");
  const [search, setSearch] = useState("");
  const [busy, setBusy] = useState<string | null>(null);
  const [notice, setNotice] = useState("");
  useEffect(() => {
    const supabase = createClient();
    void supabase.auth.getUser().then(async ({ data }) => {
      if (!data.user) { router.replace("/login"); return; }
      const { data: profile } = await supabase.from("profiles").select("is_admin").eq("id", data.user.id).maybeSingle();
      if (!profile?.is_admin) router.replace("/");
    });
  }, [router]);
  const liveMatches = matches.filter((match) => match.status === "live" || match.status === "innings_break");
  const suspendedOrExpired = users.filter((user) => !user.isActive || expired(user.subscriptionExpiresAt)).length;
  const filtered = users.filter((user) => {
    const state = stateOf(user).toLowerCase();
    return (filter === "all" || filter === state) && `${user.email} ${user.name}`.toLowerCase().includes(search.toLowerCase());
  });

  async function updateUser(id: string, patch: Record<string, unknown>) {
    setBusy(id); setNotice("");
    try {
      const response = await fetch(`/api/admin/users/${id}`, { method: "PATCH", headers: { "Content-Type": "application/json" }, body: JSON.stringify(patch) });
      const result = await response.json();
      if (!response.ok) throw new Error(result.error ?? "Could not update user.");
      setUsers((current) => current.map((entry) => entry.id === id ? { ...entry, ...(patch.isActive !== undefined ? { isActive: patch.isActive as boolean } : {}), ...(patch.planName ? { planName: patch.planName as string } : {}), ...(patch.subscriptionExpiresAt !== undefined ? { subscriptionExpiresAt: patch.subscriptionExpiresAt as string | null } : {}) } : entry));
      setNotice("User account updated.");
    } catch (error) { setNotice(error instanceof Error ? error.message : "Could not update user."); }
    finally { setBusy(null); }
  }

  function extend(id: string, days: number) {
    const current = users.find((user) => user.id === id)?.subscriptionExpiresAt;
    const base = current && new Date(current).getTime() > Date.now() ? new Date(current) : new Date();
    base.setDate(base.getDate() + days);
    void updateUser(id, { subscriptionExpiresAt: base.toISOString() });
  }

  return <section className="space-y-8">
    <div className="flex flex-wrap items-end justify-between gap-4">
      <div><p className="text-xs font-bold uppercase tracking-[0.2em] text-amber-300">Owner controls</p><h1 className="mt-2 text-3xl font-black text-white sm:text-4xl">Super Admin</h1><p className="mt-2 text-sm text-slate-400">Account access, subscriptions, and live match activity.</p></div>
      <span className="rounded-full border border-amber-300/25 bg-amber-300/10 px-3 py-1.5 text-xs font-bold uppercase tracking-wider text-amber-200">Restricted area</span>
    </div>

    <div className="grid grid-cols-2 gap-3 lg:grid-cols-5">
      {[
        ["Total users", users.length, "text-white"],
        ["Active users", users.filter((user) => stateOf(user) === "Active").length, "text-emerald-300"],
        ["Suspended / expired", suspendedOrExpired, "text-amber-200"],
        ["Total matches", matches.length, "text-white"],
        ["Live now", liveMatches.length, "text-rose-300"],
      ].map(([label, count, tone]) => <div key={label} className="rounded-2xl border border-white/10 bg-[#111a2b] p-4 sm:p-5"><p className="text-xs font-semibold text-slate-400">{label}</p><p className={`mt-3 text-3xl font-black ${tone}`}>{count}</p></div>)}
    </div>

    <section className="overflow-hidden rounded-2xl border border-white/10 bg-[#111a2b]">
      <div className="flex flex-col gap-4 border-b border-white/10 p-4 sm:flex-row sm:items-center sm:justify-between sm:p-5">
        <div><h2 className="text-lg font-bold text-white">User management</h2><p className="mt-1 text-xs text-slate-400">{users.length} accounts</p></div>
        <div className="flex flex-col gap-2 sm:flex-row">
          <input value={search} onChange={(event) => setSearch(event.target.value)} placeholder="Search email or name" aria-label="Search by email or name" className="min-h-10 rounded-lg border border-white/10 bg-[#0B1120] px-3 text-sm text-white placeholder:text-slate-500 focus:border-amber-300/50 focus:outline-none" />
          <select value={filter} onChange={(event) => setFilter(event.target.value as Filter)} aria-label="Filter users by status" className="min-h-10 rounded-lg border border-white/10 bg-[#0B1120] px-3 text-sm text-white"><option value="all">All statuses</option><option value="active">Active</option><option value="suspended">Suspended</option><option value="expired">Expired</option></select>
        </div>
      </div>
      <div className="overflow-x-auto">
        <table className="w-full min-w-[1000px] text-left text-sm">
          <thead className="bg-white/[0.025] text-[11px] uppercase tracking-wider text-slate-500"><tr>{["Email / Name", "Plan", "Status", "Subscription expiry", "Total matches", "Actions"].map((title) => <th key={title} className="px-4 py-3 font-bold">{title}</th>)}</tr></thead>
          <tbody className="divide-y divide-white/[0.06]">
            {filtered.map((user) => {
              const state = stateOf(user); const userMatches = matches.filter((match) => match.createdBy === user.id).length;
              return <tr key={user.id} className="align-top hover:bg-white/[0.02]">
                <td className="px-4 py-4"><p className="max-w-60 truncate font-semibold text-slate-100">{user.email || "Email unavailable"}</p><p className="mt-1 text-xs text-slate-500">{user.name || user.id}</p></td>
                <td className="px-4 py-4"><select disabled={busy === user.id} value={user.planName} onChange={(event) => void updateUser(user.id, { planName: event.target.value })} aria-label={`Plan for ${user.email}`} className="rounded-md border border-white/10 bg-[#0B1120] px-2 py-1.5 text-xs capitalize text-slate-200"><option value="trial">Trial</option><option value="monthly">Monthly</option><option value="yearly">Yearly</option><option value="lifetime">Lifetime</option></select></td>
                <td className="px-4 py-4"><span className={`rounded-full px-2.5 py-1 text-[11px] font-bold ${state === "Active" ? "bg-emerald-400/10 text-emerald-300" : state === "Suspended" ? "bg-rose-400/10 text-rose-300" : "bg-amber-300/10 text-amber-200"}`}>{state}</span></td>
                <td className="px-4 py-4"><p className="text-xs text-slate-300">{dateLabel(user.subscriptionExpiresAt)}</p><input type="date" aria-label={`Subscription expiry for ${user.email}`} value={user.subscriptionExpiresAt ? new Date(user.subscriptionExpiresAt).toISOString().slice(0, 10) : ""} onChange={(event) => void updateUser(user.id, { subscriptionExpiresAt: event.target.value ? new Date(`${event.target.value}T23:59:59`).toISOString() : null })} className="mt-2 max-w-40 rounded-md border border-white/10 bg-[#0B1120] px-2 py-1.5 text-xs text-slate-300 [color-scheme:dark]" /></td>
                <td className="px-4 py-4 font-semibold text-slate-200">{userMatches}</td>
                <td className="px-4 py-4"><div className="flex max-w-60 flex-wrap gap-1.5"><button disabled={busy === user.id} onClick={() => void updateUser(user.id, { isActive: !user.isActive })} className="rounded-md border border-white/10 px-2 py-1.5 text-[11px] font-bold text-slate-200 hover:border-amber-300/40 hover:text-amber-200">{user.isActive ? "Suspend" : "Activate"}</button><button disabled={busy === user.id} onClick={() => extend(user.id, 30)} className="rounded-md border border-white/10 px-2 py-1.5 text-[11px] font-bold text-slate-200 hover:border-emerald-300/40">+30 days</button><button disabled={busy === user.id} onClick={() => extend(user.id, 365)} className="rounded-md border border-white/10 px-2 py-1.5 text-[11px] font-bold text-slate-200 hover:border-emerald-300/40">+1 year</button></div></td>
              </tr>;
            })}
            {!filtered.length && <tr><td colSpan={6} className="px-4 py-12 text-center text-sm text-slate-500">No accounts match this search.</td></tr>}
          </tbody>
        </table>
      </div>
    </section>

    <section className="overflow-hidden rounded-2xl border border-white/10 bg-[#111a2b]">
      <div className="border-b border-white/10 p-4 sm:p-5"><h2 className="text-lg font-bold text-white">Match monitor</h2><p className="mt-1 text-xs text-slate-400">Latest {matches.length} matches across all accounts</p></div>
      <div className="divide-y divide-white/[0.06]">
        {matches.slice(0, 8).map((match) => <div key={match.id} className="flex flex-wrap items-center justify-between gap-3 px-4 py-3 sm:px-5"><div><p className="text-sm font-bold text-slate-100">{match.teamA} <span className="text-slate-500">vs</span> {match.teamB}</p><p className="mt-1 text-xs text-slate-500">{match.venue || "Venue not set"} · {match.matchDate ? new Date(match.matchDate).toLocaleString() : "Date not set"}</p></div><div className="flex items-center gap-3"><span className={`rounded-full px-2.5 py-1 text-[10px] font-bold uppercase ${match.status === "live" || match.status === "innings_break" ? "bg-rose-400/10 text-rose-300" : "bg-white/5 text-slate-400"}`}>{match.status.replaceAll("_", " ")}</span><a href={`/scorer/${match.id}`} className="text-xs font-bold text-amber-200 hover:text-amber-100">Open</a></div></div>)}
        {!matches.length && <p className="px-5 py-10 text-center text-sm text-slate-500">No matches have been created.</p>}
      </div>
    </section>
    {notice && <p role="status" className="fixed bottom-4 left-4 z-50 max-w-md rounded-xl border border-white/10 bg-[#172337] px-4 py-3 text-sm text-slate-100 shadow-xl">{notice}</p>}
  </section>;
}
