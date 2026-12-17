"use client";

import { useState, type FormEvent } from "react";
import { useRouter } from "next/navigation";
import { createClient } from "@/lib/supabase/client";

export type TeamOption = { id: string; name: string; short_name: string | null; logo_url?: string | null };
export type TournamentRoster = { team: TeamOption; players: Array<{ id: string; full_name: string }> };
export type PlayerOption = { id: string; full_name: string };

const inputClass = "min-h-10 rounded-lg border border-white/10 bg-[#090f27] px-3 text-sm text-white outline-none focus:border-amber-300/50";

export default function TournamentManager({ tournamentId, ownerId, allTeams, tournamentTeams, availablePlayers }: { tournamentId: string; ownerId: string; allTeams: TeamOption[]; tournamentTeams: TournamentRoster[]; availablePlayers: PlayerOption[] }) {
  const router = useRouter();
  const [teamId, setTeamId] = useState("");
  const [newTeamName, setNewTeamName] = useState("");
  const [newTeamShort, setNewTeamShort] = useState("");
  const [newPlayerName, setNewPlayerName] = useState<Record<string, string>>({});
  const [playerSelection, setPlayerSelection] = useState<Record<string, string>>({});
  const [error, setError] = useState("");
  const [busy, setBusy] = useState(false);
  const linked = new Set(tournamentTeams.map((row) => row.team.id));

  async function addTeam(id: string) {
    setError(""); setBusy(true);
    try {
      const { error: saveError } = await createClient().from("tournament_teams").insert({ tournament_id: tournamentId, team_id: id });
      if (saveError) throw saveError;
      setTeamId(""); router.refresh();
    } catch (cause) { setError(cause instanceof Error ? cause.message : "Could not add team."); }
    finally { setBusy(false); }
  }

  async function createAndAddTeam(event: FormEvent<HTMLFormElement>) {
    event.preventDefault(); setError(""); setBusy(true);
    try {
      const supabase = createClient();
      const { data: team, error: createError } = await supabase.from("teams").insert({ name: newTeamName.trim(), short_name: newTeamShort.trim().toUpperCase() || newTeamName.trim().slice(0, 5).toUpperCase(), owner_id: ownerId }).select("id").single();
      if (createError) throw createError;
      const { error: linkError } = await supabase.from("tournament_teams").insert({ tournament_id: tournamentId, team_id: team.id });
      if (linkError) throw linkError;
      setNewTeamName(""); setNewTeamShort(""); router.refresh();
    } catch (cause) { setError(cause instanceof Error ? cause.message : "Could not create team."); }
    finally { setBusy(false); }
  }

  async function addPlayerToTeam(team: TeamOption, playerId: string) {
    if (!playerId) return;
    setError(""); setBusy(true);
    try {
      const { error: saveError } = await createClient().from("team_players").insert({ team_id: team.id, player_id: playerId, is_captain: false });
      if (saveError) throw saveError;
      setPlayerSelection((current) => ({ ...current, [team.id]: "" })); router.refresh();
    } catch (cause) { setError(cause instanceof Error ? cause.message : "Could not add player."); }
    finally { setBusy(false); }
  }

  async function createPlayerForTeam(event: FormEvent<HTMLFormElement>, team: TeamOption) {
    event.preventDefault();
    const fullName = newPlayerName[team.id]?.trim();
    if (!fullName) return;
    setError(""); setBusy(true);
    try {
      const supabase = createClient();
      const { data: player, error: playerError } = await supabase.from("players").insert({ full_name: fullName, jersey_number: null, created_by: ownerId, playing_role: "Batter", batting_style: "Right-hand bat", bowling_style: null }).select("id").single();
      if (playerError) throw playerError;
      const { error: linkError } = await supabase.from("team_players").insert({ team_id: team.id, player_id: player.id, is_captain: false });
      if (linkError) throw linkError;
      setNewPlayerName((current) => ({ ...current, [team.id]: "" })); router.refresh();
    } catch (cause) { setError(cause instanceof Error ? cause.message : "Could not create player."); }
    finally { setBusy(false); }
  }

  async function removeTeam(team: TeamOption) {
    setError(""); setBusy(true);
    try {
      const { error: deleteError } = await createClient().from("tournament_teams").delete().eq("tournament_id", tournamentId).eq("team_id", team.id);
      if (deleteError) throw deleteError;
      router.refresh();
    } catch (cause) { setError(cause instanceof Error ? cause.message : "Could not remove team."); }
    finally { setBusy(false); }
  }

  return <section className="space-y-4 rounded-2xl border border-amber-100/10 bg-[#111a35] p-4 sm:p-5">
    <div><p className="text-[10px] font-black uppercase tracking-[0.18em] text-amber-300">Squad room</p><h2 className="mt-1 text-xl font-black text-white">Teams &amp; players</h2></div>
    <div className="grid gap-3 lg:grid-cols-[1fr_1fr]">
      <div className="flex gap-2"><select value={teamId} onChange={(e) => setTeamId(e.target.value)} className={`${inputClass} min-w-0 flex-1`}><option value="">Add one of your saved teams</option>{allTeams.filter((team) => !linked.has(team.id)).map((team) => <option key={team.id} value={team.id}>{team.name}</option>)}</select><button type="button" disabled={!teamId || busy} onClick={() => void addTeam(teamId)} className="rounded-lg border border-amber-300/25 px-4 text-xs font-bold text-amber-100 disabled:opacity-40">Add saved</button></div>
      <form onSubmit={createAndAddTeam} className="flex flex-wrap gap-2"><input required value={newTeamName} onChange={(e) => setNewTeamName(e.target.value)} placeholder="New team name" className={`${inputClass} min-w-0 flex-1`} /><input value={newTeamShort} onChange={(e) => setNewTeamShort(e.target.value.toUpperCase().slice(0, 5))} maxLength={5} placeholder="Tag" className={`${inputClass} w-20`} /><button disabled={busy} className="rounded-lg bg-amber-300 px-4 text-xs font-black text-[#211706] disabled:opacity-50">Create &amp; add</button></form>
    </div>
    {error && <p role="alert" className="rounded-lg border border-rose-300/20 bg-rose-300/10 p-3 text-sm text-rose-200">{error}</p>}
    <div className="grid gap-3 md:grid-cols-2">
      {tournamentTeams.map(({ team, players }) => {
        const eligible = availablePlayers.filter((player) => !players.some((linkedPlayer) => linkedPlayer.id === player.id));
        return <article key={team.id} className="rounded-xl border border-white/[0.08] bg-[#0b1127] p-4">
          <div className="flex items-start justify-between gap-3"><div><h3 className="font-black text-white">{team.name}</h3><p className="text-xs text-amber-200/70">{team.short_name || "SQUAD"} · {players.length} players</p></div><button type="button" disabled={busy} onClick={() => void removeTeam(team)} className="text-xs font-semibold text-slate-500 hover:text-rose-300">Remove</button></div>
          <div className="mt-3 flex flex-wrap gap-1.5">{players.map((player) => <span key={player.id} className="rounded-full border border-white/10 px-2.5 py-1 text-[11px] text-slate-300">{player.full_name}</span>)}{!players.length && <span className="text-xs text-slate-500">No roster entries</span>}</div>
          <div className="mt-4 grid gap-2 sm:grid-cols-2">
            <div className="flex gap-1.5"><select aria-label={`Select player for ${team.name}`} value={playerSelection[team.id] ?? ""} onChange={(e) => setPlayerSelection((current) => ({ ...current, [team.id]: e.target.value }))} className={`${inputClass} min-w-0 flex-1 text-xs`}><option value="">Saved player…</option>{eligible.map((player) => <option key={player.id} value={player.id}>{player.full_name}</option>)}</select><button type="button" disabled={!playerSelection[team.id] || busy} onClick={() => void addPlayerToTeam(team, playerSelection[team.id])} className="rounded-lg border border-white/10 px-2 text-[10px] font-bold text-slate-200 disabled:opacity-40">Add</button></div>
            <form onSubmit={(e) => void createPlayerForTeam(e, team)} className="flex gap-1.5"><input required value={newPlayerName[team.id] ?? ""} onChange={(e) => setNewPlayerName((current) => ({ ...current, [team.id]: e.target.value }))} placeholder="New player name" className={`${inputClass} min-w-0 flex-1 text-xs`} /><button disabled={busy} className="rounded-lg bg-white/10 px-2 text-[10px] font-bold text-amber-100">Create</button></form>
          </div>
        </article>;
      })}
      {!tournamentTeams.length && <p className="rounded-xl border border-dashed border-white/10 p-6 text-center text-sm text-slate-500 md:col-span-2">Add saved teams or create a new team to begin your tournament roster.</p>}
    </div>
  </section>;
}
