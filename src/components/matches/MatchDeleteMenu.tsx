"use client";

import { useState } from "react";
import { useRouter } from "next/navigation";
import { createClient } from "@/lib/supabase/client";

export async function deleteMatchData(matchId: string) {
  const supabase = createClient();
  const { error: clearError } = await supabase.from("tournaments").update({ active_match_id: null }).eq("active_match_id", matchId);
  if (clearError) throw clearError;
  const { error } = await supabase.from("matches").delete().eq("id", matchId);
  if (error) throw error;
}

export function MatchDeleteDialog({ matchId, open, onClose, onDeleted }: { matchId: string; open: boolean; onClose: () => void; onDeleted: () => void }) {
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState("");
  if (!open) return null;
  async function confirmDelete() {
    setBusy(true); setError("");
    try { await deleteMatchData(matchId); onDeleted(); }
    catch (cause) { setError(cause instanceof Error ? cause.message : "Could not delete match."); }
    finally { setBusy(false); }
  }
  return <div className="fixed inset-0 z-[110] grid place-items-center bg-black/75 p-4" onMouseDown={(event) => { if (event.target === event.currentTarget && !busy) onClose(); }}><section role="alertdialog" aria-modal="true" aria-labelledby="delete-match-title" className="w-full max-w-md rounded-2xl border border-rose-300/25 bg-[#101a35] p-5 shadow-2xl"><p className="text-[10px] font-black uppercase tracking-[0.18em] text-rose-300">Permanent action</p><h2 id="delete-match-title" className="mt-2 text-xl font-black text-white">Delete this match?</h2><p className="mt-3 text-sm leading-6 text-slate-300">Deleting this match will permanently remove all its runs, wickets, ball-by-ball history, and team win/loss records.</p>{error && <p role="alert" className="mt-3 rounded-lg border border-rose-300/20 bg-rose-300/10 p-3 text-xs text-rose-200">Could not delete match: {error}</p>}<div className="mt-5 flex justify-end gap-2"><button type="button" disabled={busy} onClick={onClose} className="min-h-10 rounded-lg border border-white/10 px-4 text-sm font-bold text-slate-200">Cancel</button><button type="button" disabled={busy} onClick={() => void confirmDelete()} className="min-h-10 rounded-lg bg-rose-500 px-4 text-sm font-black text-white disabled:opacity-50">{busy ? "Deleting…" : "Delete Match"}</button></div></section></div>;
}

export default function MatchDeleteMenu({ matchId }: { matchId: string }) {
  const router = useRouter();
  const [menuOpen, setMenuOpen] = useState(false);
  const [confirmOpen, setConfirmOpen] = useState(false);
  return <div className="relative"><button type="button" aria-label="Match actions" aria-haspopup="menu" aria-expanded={menuOpen} onClick={() => setMenuOpen((value) => !value)} className="grid h-9 w-9 place-items-center rounded-lg border border-white/10 text-xl font-black text-slate-300 hover:border-amber-300/30 hover:text-amber-200">⋮</button>{menuOpen && <div role="menu" className="absolute right-0 top-10 z-30 w-44 rounded-xl border border-white/10 bg-[#111a35] p-1.5 shadow-xl"><button role="menuitem" type="button" onClick={() => { setMenuOpen(false); setConfirmOpen(true); }} className="min-h-10 w-full rounded-lg px-3 text-left text-sm font-bold text-rose-300 hover:bg-rose-400/10">Delete Match</button></div>}<MatchDeleteDialog matchId={matchId} open={confirmOpen} onClose={() => setConfirmOpen(false)} onDeleted={() => router.refresh()} /></div>;
}
