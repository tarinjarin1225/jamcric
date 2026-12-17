"use client";

import { useState } from "react";
import { useRouter } from "next/navigation";
import type { MouseEvent } from "react";
import { createClient } from "@/lib/supabase/client";

function errorMessage(cause: unknown) {
  if (cause && typeof cause === "object" && "message" in cause && typeof cause.message === "string") return cause.message;
  return cause instanceof Error ? cause.message : "Could not delete tournament.";
}

export default function TournamentDeleteMenu({ tournamentId, redirectToHub = false }: { tournamentId: string; redirectToHub?: boolean }) {
  const router = useRouter();
  const [menuOpen, setMenuOpen] = useState(false);
  const [confirmOpen, setConfirmOpen] = useState(false);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState("");

  async function deleteTournament() {
    setBusy(true); setError("");
    try {
      const supabase = createClient();
      const { data: { user }, error: authError } = await supabase.auth.getUser();
      if (authError) throw authError;
      if (!user) throw new Error("Sign in to delete this tournament.");
      const { data: cleared, error: clearError } = await supabase.from("tournaments").update({ active_match_id: null }).eq("id", tournamentId).eq("owner_id", user.id).select("id").maybeSingle();
      if (clearError) throw clearError;
      if (!cleared) throw new Error("Tournament not found or you do not own it.");
      const { data: deleted, error: deleteError } = await supabase.from("tournaments").delete().eq("id", tournamentId).eq("owner_id", user.id).select("id").maybeSingle();
      if (deleteError) throw deleteError;
      if (!deleted) throw new Error("Tournament was not deleted. Check that you still own it.");
      setConfirmOpen(false);
      if (redirectToHub) router.push("/tournaments");
      router.refresh();
    } catch (cause) {
      setError(errorMessage(cause));
    } finally { setBusy(false); }
  }

  const stop = (event: MouseEvent<HTMLButtonElement>) => { event.preventDefault(); event.stopPropagation(); };
  return <div className="relative" onClick={(event) => { event.preventDefault(); event.stopPropagation(); }}>
    <button type="button" aria-label="Tournament actions" aria-haspopup="menu" aria-expanded={menuOpen} onClick={(event) => { stop(event); setMenuOpen((open) => !open); }} className="grid h-9 w-9 place-items-center rounded-lg border border-white/10 bg-[#0b1127]/80 text-xl font-black text-slate-300 transition hover:border-amber-300/40 hover:text-amber-200">⋮</button>
    {menuOpen && <div role="menu" className="absolute right-0 top-10 z-30 w-48 rounded-xl border border-white/10 bg-[#111a35] p-1.5 shadow-xl"><button role="menuitem" type="button" onClick={(event) => { stop(event); setMenuOpen(false); setConfirmOpen(true); }} className="min-h-10 w-full rounded-lg px-3 text-left text-sm font-bold text-rose-300 hover:bg-rose-400/10">Delete Tournament</button></div>}
    {confirmOpen && <div className="fixed inset-0 z-[110] grid place-items-center bg-black/75 p-4" onMouseDown={(event) => { event.preventDefault(); event.stopPropagation(); if (event.target === event.currentTarget && !busy) setConfirmOpen(false); }}><section role="alertdialog" aria-modal="true" aria-labelledby="delete-tournament-title" className="w-full max-w-md rounded-2xl border border-rose-300/25 bg-[#101a35] p-5 shadow-2xl" onClick={(event) => event.stopPropagation()}><p className="text-[10px] font-black uppercase tracking-[0.18em] text-rose-300">Permanent action</p><h2 id="delete-tournament-title" className="mt-2 text-xl font-black text-white">Delete this tournament?</h2><p className="mt-3 text-sm leading-6 text-slate-300">Deleting this tournament will permanently delete all matches, ball-by-ball history, player runs/wickets, and team win/loss records from this tournament. This cannot be undone.</p>{error && <p role="alert" className="mt-3 rounded-lg border border-rose-300/20 bg-rose-300/10 p-3 text-xs text-rose-200">Could not delete tournament: {error}</p>}<div className="mt-5 flex justify-end gap-2"><button type="button" disabled={busy} onClick={(event) => { stop(event); setConfirmOpen(false); }} className="min-h-10 rounded-lg border border-white/10 px-4 text-sm font-bold text-slate-200">Cancel</button><button type="button" disabled={busy} onClick={(event) => { stop(event); void deleteTournament(); }} className="min-h-10 rounded-lg bg-rose-500 px-4 text-sm font-black text-white disabled:opacity-50">{busy ? "Deleting…" : "Delete Tournament"}</button></div></section></div>}
  </div>;
}
