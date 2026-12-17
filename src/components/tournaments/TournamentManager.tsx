"use client";

import { useEffect, useState, type FormEvent } from "react";
import Link from "next/link";
import { useRouter } from "next/navigation";
import { createClient } from "@/lib/supabase/client";

export type TeamOption = { id: string; name: string; short_name: string | null; logo_url?: string | null };
export type TournamentRoster = { team: TeamOption; players: Array<{ id: string; full_name: string; player_code: string; created_by: string | null; added_by: string | null }> };
export type PlayerOption = { id: string; full_name: string; player_code: string };

const inputClass = "min-h-10 rounded-lg border border-white/10 bg-[#090f27] px-3 text-sm text-white outline-none focus:border-amber-300/50";

export default function TournamentManager({ tournamentId, ownerId, allTeams, tournamentTeams }: { tournamentId: string; ownerId: string; allTeams: TeamOption[]; tournamentTeams: TournamentRoster[] }) {
  const router = useRouter();
  const [teamId, setTeamId] = useState("");
  const [newTeamName, setNewTeamName] = useState("");
  const [newTeamShort, setNewTeamShort] = useState("");
  const [newPlayerName, setNewPlayerName] = useState<Record<string, string>>({});
  const [playerSearch, setPlayerSearch] = useState<Record<string, string>>({});
  const [playerResults, setPlayerResults] = useState<Record<string, PlayerOption[]>>({});
  const [error, setError] = useState("");
  const [busy, setBusy] = useState(false);
  const linked = new Set(tournamentTeams.map((row) => row.team.id));

  useEffect(() => {
    const timers: number[] = [];
    for (const [teamKey, query] of Object.entries(playerSearch)) {
      const term = query.trim();
      if (!term) { setPlayerResults((current) => ({ ...current, [teamKey]: [] })); continue; }
      timers.push(window.setTimeout(async () => {
        const supabase = createClient();
        const fields = "id, full_name, player_code";
        const [byName, byCode] = await Promise.all([
          supabase.from("players").select(fields).ilike("full_name", `%${term}%`).limit(8),
          supabase.from("players").select(fields).ilike("player_code", `%${term}%`).limit(8),
        ]);
        const currentTeam = tournamentTeams.find((entry) => entry.team.id === teamKey);
        const existingIds = new Set(currentTeam?.players.map((player) => player.id) ?? []);
        const results = new Map<string, PlayerOption>();
        for (const player of [...(byName.data ?? []), ...(byCode.data ?? [])] as PlayerOption[]) if (!existingIds.has(player.id)) results.set(player.id, player);
        setPlayerResults((current) => ({ ...current, [teamKey]: Array.from(results.values()) }));
      }, 250));
    }
    return () => timers.forEach((timer) => window.clearTimeout(timer));
  }, [playerSearch, tournamentTeams]);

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
      setPlayerSearch((current) => ({ ...current, [team.id]: "" })); router.refresh();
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
      const { data: existing, error: lookupError } = await supabase.from("players").select("id").ilike("full_name", fullName).limit(1).maybeSingle();
      if (lookupError) throw lookupError;
      if (existing) {
        const { error: addError } = await supabase.from("team_players").insert({ team_id: team.id, player_id: existing.id, is_captain: false });
        if (addError) throw addError;
        setNewPlayerName((current) => ({ ...current, [team.id]: "" })); router.refresh(); return;
      }
      const { data: player, error: playerError } = await supabase.from("players").insert({ full_name: fullName, jersey_number: null, created_by: ownerId, playing_role: "Batter", batting_style: "Right-hand bat", bowling_style: null }).select("id, player_code").single();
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
        const results = playerResults[team.id] ?? [];
        return <article key={team.id} className="rounded-xl border border-white/[0.08] bg-[#0b1127] p-4">
          <div className="flex items-start justify-between gap-3"><div><h3 className="font-black text-white">{team.name}</h3><p className="text-xs text-amber-200/70">{team.short_name || "SQUAD"} · {players.length} players</p></div><button type="button" disabled={busy} onClick={() => void removeTeam(team)} className="text-xs font-semibold text-slate-500 hover:text-rose-300">Remove</button></div>
          <div className="mt-3 flex flex-wrap gap-1.5">{players.map((player) => <span key={player.id} title={player.added_by === ownerId ? "Added by you" : "Added by another scorer"} className="rounded-full border border-white/10 px-2.5 py-1 text-[11px] text-slate-300"><Link href={`/players/${encodeURIComponent(player.player_code)}`} className="hover:text-amber-200 hover:underline">{player.full_name} <b className="text-amber-200">{player.player_code}</b></Link>{player.added_by !== ownerId && <span className="ml-1 text-slate-500">🔒</span>}</span>)}{!players.length && <span className="text-xs text-slate-500">No roster entries</span>}</div>
          <div className="mt-4 grid gap-2 sm:grid-cols-2">
            <div className="relative"><input aria-label={`Search players for ${team.name}`} value={playerSearch[team.id] ?? ""} onChange={(e) => setPlayerSearch((current) => ({ ...current, [team.id]: e.target.value }))} placeholder="Search name or JC-code" className={`${inputClass} w-full text-xs`} />{Boolean(playerSearch[team.id]?.trim()) && <div className="absolute inset-x-0 top-full z-20 mt-1 max-h-40 overflow-y-auto rounded-lg border border-white/10 bg-[#111a35] shadow-xl">{results.map((player) => <button key={player.id} type="button" disabled={busy} onClick={() => void addPlayerToTeam(team, player.id)} className="flex w-full items-center justify-between gap-2 border-b border-white/[0.06] px-3 py-2 text-left last:border-0 hover:bg-white/5"><span className="truncate text-xs text-white">{player.full_name}</span><b className="shrink-0 text-[10px] text-emerald-200">{player.player_code}</b></button>)}{!results.length && <p className="px-3 py-2 text-xs text-slate-500">No match found. Create a new player below.</p>}</div>}</div>
            <form onSubmit={(e) => void createPlayerForTeam(e, team)} className="flex gap-1.5"><input required value={newPlayerName[team.id] ?? ""} onChange={(e) => setNewPlayerName((current) => ({ ...current, [team.id]: e.target.value }))} placeholder="New player name" className={`${inputClass} min-w-0 flex-1 text-xs`} /><button disabled={busy} className="rounded-lg bg-white/10 px-2 text-[10px] font-bold text-amber-100">Create</button></form>
          </div>
        </article>;
      })}
      {!tournamentTeams.length && <p className="rounded-xl border border-dashed border-white/10 p-6 text-center text-sm text-slate-500 md:col-span-2">Add saved teams or create a new team to begin your tournament roster.</p>}
    </div>
  </section>;
}
