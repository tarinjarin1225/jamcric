"use client";

import { useEffect, useState } from "react";
import { createClient } from "@/lib/supabase/client";

const modes = [
  ["live_score", "Live Score Ticker"], ["point_table", "Point Table"], ["top_batsmen", "Top 5 Batsmen"],
  ["top_bowlers", "Top 5 Bowlers"], ["most_sixes", "Most Sixes"], ["most_fours", "Most Fours"],
] as const;

export default function TournamentBroadcastController({ tournamentId, activeMode }: { tournamentId: string; activeMode: string }) {
  const [mode, setMode] = useState(activeMode);
  const [message, setMessage] = useState("");
  const [busy, setBusy] = useState(false);
  const [url, setUrl] = useState(`/overlay/tournament/${tournamentId}`);
  useEffect(() => setUrl(`${window.location.origin}/overlay/tournament/${tournamentId}`), [tournamentId]);

  async function chooseMode(nextMode: string) {
    setBusy(true); setMessage("");
    const { error } = await createClient().from("tournaments").update({ overlay_mode: nextMode }).eq("id", tournamentId);
    if (error) setMessage(error.message);
    else setMode(nextMode);
    setBusy(false);
  }

  async function copy() {
    try { await navigator.clipboard.writeText(url); setMessage("Overlay link copied."); }
    catch { setMessage("Copy was blocked. Select and copy the link above."); }
  }

  return <section className="rounded-2xl border border-amber-300/20 bg-[linear-gradient(135deg,#111a35,#0b1025)] p-4 sm:p-5">
    <div className="flex flex-wrap items-start justify-between gap-4"><div><p className="text-[10px] font-black uppercase tracking-[0.18em] text-amber-300">One feed · all graphics</p><h2 className="mt-1 text-xl font-black text-white">Broadcast Overlay Controller</h2><p className="mt-1 text-xs text-slate-400">One PRISM / OBS URL switches between the match ticker and tournament graphics.</p></div><a href={`/overlay/tournament/${tournamentId}`} target="_blank" rel="noreferrer" className="rounded-lg border border-amber-200/20 px-3 py-2 text-xs font-bold text-amber-100 hover:bg-amber-200/10">Preview overlay ↗</a></div>
    <div className="mt-4 flex flex-wrap gap-2">{modes.map(([id, label]) => <button key={id} type="button" disabled={busy} onClick={() => void chooseMode(id)} className={`min-h-10 rounded-lg border px-3 text-xs font-bold transition ${mode === id ? "border-amber-300/40 bg-amber-300 text-[#211706]" : "border-white/10 bg-[#090f27] text-slate-300 hover:border-amber-200/30 hover:text-amber-100"}`}>{label}</button>)}</div>
    <div className="mt-4 flex flex-col gap-2 sm:flex-row"><input readOnly value={url} aria-label="Public tournament overlay URL" className="min-h-10 min-w-0 flex-1 rounded-lg border border-white/10 bg-[#090f27] px-3 text-xs text-slate-300" /><button type="button" onClick={() => void copy()} className="rounded-lg bg-amber-300 px-4 py-2 text-xs font-black text-[#211706] hover:bg-amber-200">Copy overlay link</button></div>
    {message && <p role="status" className="mt-2 text-xs text-amber-100/80">{message}</p>}
  </section>;
}
