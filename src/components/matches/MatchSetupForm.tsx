"use client";

import { useMemo, useState, type FormEvent } from "react";
import { useRouter } from "next/navigation";
import { createClient } from "@/lib/supabase/client";

export type TossDecision = "bat" | "bowl";
export type SetupStep = 1 | 2 | 3;

export interface SetupPlayer {
  id: string;
  full_name: string;
  player_code: string;
  jersey_number: number | null;
  playing_role: string | null;
  is_playing_xi: boolean;
  has_match_row: boolean;
}

export interface SetupTeam {
  id: string;
  name: string;
  short_name: string | null;
  logo_url: string | null;
  players: SetupPlayer[];
}

interface MatchSetupFormProps {
  matchId: string;
  tournamentId?: string | null;
  teamA: SetupTeam;
  teamB: SetupTeam;
  maxPlayers: number;
  userId: string;
  initialTossWinnerId: string | null;
  initialTossDecision: TossDecision | null;
}

type PickerRole = "striker" | "non_striker" | "bowler";

function getError(error: unknown) {
  if (error instanceof Error) return error.message;
  if (typeof error === "object" && error !== null && "message" in error && typeof error.message === "string") return error.message;
  return "Something went wrong. Please try again.";
}

function playerLabel(player: SetupPlayer) {
  return player.full_name;
}

export default function MatchSetupForm({ matchId, tournamentId, teamA: initialTeamA, teamB: initialTeamB, maxPlayers, userId, initialTossWinnerId, initialTossDecision }: MatchSetupFormProps) {
  const router = useRouter();
  const [teamA, setTeamA] = useState(initialTeamA);
  const [teamB, setTeamB] = useState(initialTeamB);
  const [step, setStep] = useState<SetupStep>(1);
  const [tossWinnerId, setTossWinnerId] = useState(initialTossWinnerId ?? "");
  const [tossDecision, setTossDecision] = useState<TossDecision | "">(initialTossDecision ?? "");
  const [strikerId, setStrikerId] = useState("");
  const [nonStrikerId, setNonStrikerId] = useState("");
  const [bowlerId, setBowlerId] = useState("");
  const [pickerRole, setPickerRole] = useState<PickerRole | null>(null);
  const [pickerSearch, setPickerSearch] = useState("");
  const [error, setError] = useState("");
  const [busy, setBusy] = useState(false);

  const battingTeam = useMemo(() => {
    if (!tossWinnerId || !tossDecision) return null;
    return tossDecision === "bat"
      ? (tossWinnerId === teamA.id ? teamA : teamB)
      : (tossWinnerId === teamA.id ? teamB : teamA);
  }, [teamA, teamB, tossWinnerId, tossDecision]);
  const bowlingTeam = battingTeam?.id === teamA.id ? teamB : battingTeam ? teamA : null;
  const selectedCountA = teamA.players.filter((player) => player.is_playing_xi).length;
  const selectedCountB = teamB.players.filter((player) => player.is_playing_xi).length;
  const pickerTeam = pickerRole === "bowler" ? bowlingTeam : battingTeam;
  const pickerPlayers = (pickerTeam?.players ?? []).filter((player) => `${player.full_name} ${player.player_code} ${player.jersey_number ?? ""}`.toLowerCase().includes(pickerSearch.trim().toLowerCase()));
  const typedName = pickerSearch.trim();
  const existingName = pickerTeam?.players.some((player) => player.full_name.trim().toLowerCase() === typedName.toLowerCase() || player.player_code.toLowerCase() === typedName.toLowerCase() || String(player.jersey_number ?? "") === typedName) ?? false;
  const pickerSelectedId = pickerRole === "striker" ? strikerId : pickerRole === "non_striker" ? nonStrikerId : bowlerId;
  const otherBatterId = pickerRole === "striker" ? nonStrikerId : pickerRole === "non_striker" ? strikerId : "";

  function teamState(teamId: string) {
    return teamId === teamA.id ? teamA : teamB;
  }

  function updateLocalPlayer(teamId: string, playerId: string, update: (player: SetupPlayer) => SetupPlayer) {
    const setter = teamId === teamA.id ? setTeamA : setTeamB;
    setter((current) => ({ ...current, players: current.players.map((player) => player.id === playerId ? update(player) : player) }));
  }

  async function setPlayingXi(teamId: string, playerId: string, checked: boolean): Promise<boolean> {
    const team = teamState(teamId);
    const player = team.players.find((item) => item.id === playerId);
    if (!player) return false;
    if (player.is_playing_xi === checked) return true;
    const count = team.players.filter((item) => item.is_playing_xi).length;
    if (checked && count >= maxPlayers) {
      setError(`This match allows up to ${maxPlayers} players per side.`);
      return false;
    }

    setBusy(true);
    setError("");
    try {
      const supabase = createClient();
      const query = player.has_match_row
        ? supabase.from("match_squads").update({ is_playing_xi: checked }).eq("match_id", matchId).eq("team_id", teamId).eq("player_id", playerId)
        : supabase.from("match_squads").insert({ match_id: matchId, team_id: teamId, player_id: playerId, is_playing_xi: checked });
      const { error: saveError } = await query;
      if (saveError) throw saveError;
      updateLocalPlayer(teamId, playerId, (current) => ({ ...current, is_playing_xi: checked, has_match_row: true }));
      return true;
    } catch (saveError) {
      setError(getError(saveError));
      return false;
    } finally {
      setBusy(false);
    }
  }

  async function confirmToss(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    if (!tossWinnerId || !tossDecision) return;
    setBusy(true);
    setError("");
    try {
      const { error: saveError } = await createClient().from("matches").update({ toss_winner_id: tossWinnerId, toss_decision: tossDecision }).eq("id", matchId);
      if (saveError) throw saveError;
      setStep(3);
    } catch (saveError) {
      setError(getError(saveError));
    } finally {
      setBusy(false);
    }
  }

  function openPicker(role: PickerRole) {
    setPickerRole(role);
    setPickerSearch("");
    setError("");
  }

  function assignPlayer(role: PickerRole, playerId: string) {
    if (role === "striker") setStrikerId(playerId);
    if (role === "non_striker") setNonStrikerId(playerId);
    if (role === "bowler") setBowlerId(playerId);
    setPickerRole(null);
    setPickerSearch("");
  }

  async function selectPlayer(role: PickerRole, player: SetupPlayer) {
    const team = role === "bowler" ? bowlingTeam : battingTeam;
    if (!team) return;
    if (role !== "bowler" && player.id === otherBatterId) {
      setError("Striker and non-striker must be different players.");
      return;
    }
    if (!player.is_playing_xi) {
      const addedToXi = await setPlayingXi(team.id, player.id, true);
      if (!addedToXi) return;
    }
    assignPlayer(role, player.id);
  }

  async function addTypedPlayer() {
    const team = pickerTeam;
    if (!team || !typedName) return;
    const count = team.players.filter((player) => player.is_playing_xi).length;
    if (count >= maxPlayers) {
      setError(`This match allows up to ${maxPlayers} players per side.`);
      return;
    }

    setBusy(true);
    setError("");
    try {
      const supabase = createClient();
      const { data: player, error: playerError } = await supabase.from("players").insert({
        full_name: typedName,
        jersey_number: null,
        playing_role: "Batter",
        batting_style: "Right-hand bat",
        created_by: userId,
      }).select("id, full_name, player_code, jersey_number, playing_role").single();
      if (playerError) throw playerError;

      const { error: teamError } = await supabase.from("team_players").insert({ team_id: team.id, player_id: player.id, is_captain: false });
      if (teamError) {
        await supabase.from("players").delete().eq("id", player.id);
        throw teamError;
      }
      const { error: matchError } = await supabase.from("match_squads").insert({ match_id: matchId, team_id: team.id, player_id: player.id, is_playing_xi: true });
      if (matchError) {
        await supabase.from("team_players").delete().eq("team_id", team.id).eq("player_id", player.id);
        await supabase.from("players").delete().eq("id", player.id);
        throw matchError;
      }

      const newPlayer: SetupPlayer = { ...player, is_playing_xi: true, has_match_row: true };
      const setter = team.id === teamA.id ? setTeamA : setTeamB;
      setter((current) => ({ ...current, players: [...current.players, newPlayer] }));
      assignPlayer(pickerRole!, newPlayer.id);
    } catch (addError) {
      setError(getError(addError));
    } finally {
      setBusy(false);
    }
  }

  async function startInnings(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    if (!battingTeam || !bowlingTeam || !strikerId || !nonStrikerId || !bowlerId || strikerId === nonStrikerId) {
      setError("Select different striker and non-striker players and an opening bowler.");
      return;
    }
    setBusy(true);
    setError("");
    try {
      const supabase = createClient();
      const { error: matchError } = await supabase.from("matches").update({ toss_winner_id: tossWinnerId, toss_decision: tossDecision, status: "live" }).eq("id", matchId);
      if (matchError) throw matchError;
      if (tournamentId) {
        const { error: tournamentError } = await supabase.from("tournaments").update({ active_match_id: matchId }).eq("id", tournamentId);
        if (tournamentError) throw tournamentError;
      }

      const { error: inningsError } = await supabase.from("innings").upsert({
        match_id: matchId,
        innings_number: 1,
        batting_team_id: battingTeam.id,
        bowling_team_id: bowlingTeam.id,
        striker_id: strikerId,
        non_striker_id: nonStrikerId,
        current_bowler_id: bowlerId,
        total_runs: 0,
        wickets: 0,
        legal_balls: 0,
        extras: { wides: 0, no_balls: 0, byes: 0, leg_byes: 0 },
        is_completed: false,
      }, { onConflict: "match_id,innings_number" });
      if (inningsError) throw inningsError;
      router.push(`/scorer/${matchId}`);
      router.refresh();
    } catch (saveError) {
      setError(getError(saveError));
    } finally {
      setBusy(false);
    }
  }

  const tossWinner = [teamA, teamB].find((team) => team.id === tossWinnerId);
  const tossBatting = battingTeam;
  const stepItems: { id: SetupStep; label: string }[] = [{ id: 1, label: "Toss" }, { id: 2, label: "Playing XI" }, { id: 3, label: "Openers" }];

  return (
    <div className="space-y-4">
      <nav aria-label="Match setup steps" className="grid grid-cols-3 overflow-hidden rounded-xl border border-white/10 bg-[#111a2b]">
        {stepItems.map((item) => <button key={item.id} type="button" onClick={() => item.id === 1 || (item.id === 2 && tossWinnerId && tossDecision) || (item.id === 3 && tossWinnerId && tossDecision) ? setStep(item.id) : undefined} className={`relative min-h-12 px-2 text-xs font-bold transition sm:text-sm ${step === item.id ? "bg-emerald-400/10 text-emerald-300" : "text-slate-500 hover:text-slate-300"}`}><span className="mr-1.5">{item.id}</span>{item.label}{step === item.id && <span className="absolute inset-x-0 bottom-0 h-0.5 bg-[#10B981]" />}</button>)}
      </nav>

      {step === 1 && (
        <form onSubmit={confirmToss} className="rounded-2xl border border-white/10 bg-[#111a2b] p-5 sm:p-7">
          <p className="text-xs font-black uppercase tracking-[0.16em] text-emerald-300">Step 1 · Toss</p>
          <h2 className="mt-2 text-xl font-bold text-white sm:text-2xl">Who won the toss?</h2>
          <div className="mt-4 grid grid-cols-2 gap-3">
            {[teamA, teamB].map((team) => <button key={team.id} type="button" aria-pressed={tossWinnerId === team.id} onClick={() => { setTossWinnerId(team.id); setError(""); }} className={`min-h-14 rounded-xl border px-3 text-sm font-black transition sm:text-base ${tossWinnerId === team.id ? "border-emerald-400/50 bg-emerald-400/10 text-emerald-200" : "border-white/10 bg-[#0B1120] text-slate-300"}`}>{team.short_name || team.name}</button>)}
          </div>
          <h2 className="mt-6 text-xl font-bold text-white">Elected to</h2>
          <div className="mt-4 grid grid-cols-2 gap-3">
            {([{ value: "bat", label: "Bat First" }, { value: "bowl", label: "Field First" }] as const).map((option) => <button key={option.value} type="button" aria-pressed={tossDecision === option.value} onClick={() => { setTossDecision(option.value); setError(""); }} className={`min-h-14 rounded-xl border px-3 text-sm font-black transition ${tossDecision === option.value ? "border-emerald-400/50 bg-emerald-400/10 text-emerald-200" : "border-white/10 bg-[#0B1120] text-slate-300"}`}>{option.label}</button>)}
          </div>
          {tossWinner && tossBatting && <p className="mt-5 rounded-full border border-emerald-400/20 bg-emerald-400/[0.06] px-4 py-3 text-center text-sm font-semibold text-emerald-200">✓ {tossWinner.name} won toss · {tossBatting.name} will bat</p>}
          <div className="mt-5 grid gap-2 sm:grid-cols-[1fr_auto]">
            <button type="submit" disabled={!tossWinnerId || !tossDecision || busy} className="min-h-12 rounded-xl bg-[#10B981] px-5 text-sm font-black text-[#052016] disabled:opacity-50">{busy ? "Saving toss…" : "Confirm Toss →"}</button>
            <button type="button" disabled={!tossWinnerId || !tossDecision} onClick={() => setStep(2)} className="min-h-12 rounded-xl border border-white/15 px-4 text-xs font-bold text-slate-300 disabled:opacity-40">Select Playing XI ({selectedCountA}/{maxPlayers} · {selectedCountB}/{maxPlayers})</button>
          </div>
        </form>
      )}

      {step === 2 && (
        <section className="rounded-2xl border border-white/10 bg-[#111a2b] p-5 sm:p-7">
          <p className="text-xs font-black uppercase tracking-[0.16em] text-emerald-300">Step 2 · Optional Playing XI</p>
          <h2 className="mt-2 text-xl font-bold text-white">Pick your match players</h2>
          <p className="mt-1 text-sm text-slate-400">You can skip this and choose your openers directly. {maxPlayers} players maximum per side.</p>
          <div className="mt-5 grid gap-4 sm:grid-cols-2"><XICard team={teamA} maxPlayers={maxPlayers} busy={busy} onToggle={(playerId, checked) => void setPlayingXi(teamA.id, playerId, checked)} /><XICard team={teamB} maxPlayers={maxPlayers} busy={busy} onToggle={(playerId, checked) => void setPlayingXi(teamB.id, playerId, checked)} /></div>
          {error && <p role="alert" className="mt-4 rounded-lg border border-rose-400/20 bg-rose-400/10 px-3 py-2 text-sm text-rose-200">{error}</p>}
          <div className="mt-5 flex flex-col-reverse gap-2 sm:flex-row sm:justify-between"><button type="button" onClick={() => setStep(1)} className="min-h-11 rounded-lg border border-white/15 px-4 text-sm font-semibold text-slate-300">← Back to Toss</button><button type="button" onClick={() => { setStep(3); setError(""); }} className="min-h-11 rounded-lg bg-[#10B981] px-5 text-sm font-black text-[#052016]">Continue to Openers →</button></div>
        </section>
      )}

      {step === 3 && battingTeam && bowlingTeam && (
        <form onSubmit={startInnings} className="space-y-4">
          <section className="rounded-2xl border border-white/10 bg-[#111a2b] p-5 sm:p-7">
            <p className="text-xs font-black uppercase tracking-[0.16em] text-emerald-300">Step 3 · Setup 1st Innings</p>
            <h2 className="mt-2 text-xl font-bold text-white sm:text-2xl">Select your openers</h2>
            <div className="mt-5 grid gap-4 sm:grid-cols-2">
              <OpenersCard title={`Batting — ${battingTeam.name}`} rows={[{ role: "striker", label: "Striker (on strike)", playerId: strikerId }, { role: "non_striker", label: "Non-Striker", playerId: nonStrikerId }]} team={battingTeam} onOpen={openPicker} />
              <OpenersCard title={`Bowling — ${bowlingTeam.name}`} rows={[{ role: "bowler", label: "Opening Bowler", playerId: bowlerId }]} team={bowlingTeam} onOpen={openPicker} />
            </div>
            {error && <p role="alert" className="mt-4 rounded-lg border border-rose-400/20 bg-rose-400/10 px-3 py-2 text-sm text-rose-200">{error}</p>}
            <div className="mt-5 flex flex-col-reverse gap-2 sm:flex-row sm:justify-between"><button type="button" onClick={() => setStep(2)} className="min-h-11 rounded-lg border border-white/15 px-4 text-sm font-semibold text-slate-300">Select Playing XI ({selectedCountA}/{maxPlayers} · {selectedCountB}/{maxPlayers})</button><button type="submit" disabled={!strikerId || !nonStrikerId || !bowlerId || strikerId === nonStrikerId || busy} className="min-h-12 rounded-xl bg-[#10B981] px-6 text-sm font-black text-[#052016] disabled:opacity-50">{busy ? "Starting…" : "Start Innings →"}</button></div>
          </section>
        </form>
      )}

      {pickerRole && pickerTeam && (
        <PlayerPicker
          team={pickerTeam}
          players={pickerPlayers}
          search={pickerSearch}
          onSearch={setPickerSearch}
          selectedId={pickerSelectedId}
          disabledId={otherBatterId}
          canAdd={Boolean(typedName) && !existingName}
          maxPlayers={maxPlayers}
          busy={busy}
          error={error}
          onClose={() => { setPickerRole(null); setError(""); }}
          onChoose={(player) => void selectPlayer(pickerRole, player)}
          onAdd={() => void addTypedPlayer()}
        />
      )}
    </div>
  );
}

function XICard({ team, maxPlayers, busy, onToggle }: { team: SetupTeam; maxPlayers: number; busy: boolean; onToggle: (playerId: string, checked: boolean) => void }) {
  const selected = team.players.filter((player) => player.is_playing_xi).length;
  return <section className="overflow-hidden rounded-xl border border-white/10 bg-[#0B1120]/70"><header className="flex items-center justify-between gap-3 border-b border-white/[0.07] p-4"><h3 className="truncate font-bold text-white">{team.name}</h3><span className="rounded-full border border-emerald-400/20 bg-emerald-400/10 px-2.5 py-1 text-xs font-black text-emerald-300">{selected}/{maxPlayers}</span></header>{team.players.length === 0 ? <p className="p-4 text-sm text-slate-500">No squad players yet. Add players from the opener picker.</p> : <ul className="max-h-64 divide-y divide-white/[0.05] overflow-y-auto">{team.players.map((player) => <li key={player.id}><label className="flex min-h-12 cursor-pointer items-center gap-3 px-4 py-2"><input type="checkbox" checked={player.is_playing_xi} disabled={busy || (!player.is_playing_xi && selected >= maxPlayers)} onChange={(event) => onToggle(player.id, event.target.checked)} className="h-4 w-4 accent-emerald-500" /><span className="min-w-0 flex-1 truncate text-sm font-medium text-slate-200">{playerLabel(player)}</span><span className="text-[10px] font-semibold text-slate-500">{player.playing_role || "Player"}</span></label></li>)}</ul>}</section>;
}

function OpenersCard({ title, rows, team, onOpen }: { title: string; rows: { role: PickerRole; label: string; playerId: string }[]; team: SetupTeam; onOpen: (role: PickerRole) => void }) {
  return <section className="rounded-xl border border-white/10 bg-[#0B1120]/60 p-4"><h3 className="mb-3 text-sm font-bold text-white">{title}</h3><div className="space-y-2">{rows.map((row) => { const player = team.players.find((item) => item.id === row.playerId); return <button key={row.role} type="button" onClick={() => onOpen(row.role)} className="flex min-h-14 w-full items-center justify-between gap-3 rounded-lg border border-white/10 bg-[#111a2b] px-3 text-left transition hover:border-emerald-400/30"><span><span className="block text-[10px] font-bold uppercase tracking-wide text-slate-500">{row.label}</span><span className={`mt-1 block text-sm font-semibold ${player ? "text-white" : "text-slate-500"}`}>{player ? playerLabel(player) : "Tap to select…"}</span></span><span className="text-lg text-emerald-300">{player ? "✓" : "+"}</span></button>; })}</div></section>;
}

function PlayerPicker({ team, players, search, onSearch, selectedId, disabledId, canAdd, maxPlayers, busy, error, onClose, onChoose, onAdd }: { team: SetupTeam; players: SetupPlayer[]; search: string; onSearch: (value: string) => void; selectedId: string; disabledId: string; canAdd: boolean; maxPlayers: number; busy: boolean; error: string; onClose: () => void; onChoose: (player: SetupPlayer) => void; onAdd: () => void }) {
  return <div className="fixed inset-0 z-[80] flex items-end justify-center bg-black/70 p-0 sm:items-center sm:p-5" onMouseDown={(event) => { if (event.target === event.currentTarget) onClose(); }}><section role="dialog" aria-modal="true" aria-label={`Choose a player for ${team.name}`} className="max-h-[88vh] w-full max-w-lg overflow-hidden rounded-t-2xl border border-white/10 bg-[#111a2b] shadow-2xl sm:rounded-2xl"><header className="border-b border-white/[0.07] p-4 sm:p-5"><div className="mx-auto mb-3 h-1 w-10 rounded-full bg-white/20 sm:hidden"/><div className="flex items-center justify-between"><div><p className="text-xs font-bold uppercase tracking-wide text-emerald-300">{team.name}</p><h2 className="mt-1 font-bold text-white">Select Player</h2></div><button type="button" onClick={onClose} aria-label="Close player picker" className="flex h-9 w-9 items-center justify-center rounded-lg border border-white/10 text-slate-300">×</button></div><input autoFocus value={search} onChange={(event) => onSearch(event.target.value)} placeholder="Search name, player code, or jersey..." className="mt-4 min-h-11 w-full rounded-lg border border-white/10 bg-[#0B1120] px-3 text-sm text-white outline-none placeholder:text-slate-500 focus:border-emerald-400/50"/></header><div className="max-h-[48vh] overflow-y-auto p-2"><p className="px-2 py-2 text-[10px] font-bold uppercase tracking-[0.14em] text-slate-500">From squad · joins the XI</p>{players.length === 0 ? <p className="px-2 py-5 text-sm text-slate-500">No matching squad players.</p> : players.map((player) => { const atLimit = !player.is_playing_xi && team.players.filter((item) => item.is_playing_xi).length >= maxPlayers; const unavailable = player.id === disabledId || atLimit; return <button key={player.id} type="button" disabled={busy || unavailable} onClick={() => onChoose(player)} className={`flex min-h-12 w-full items-center justify-between gap-3 rounded-lg px-3 text-left transition hover:bg-white/[0.05] disabled:opacity-40 ${player.id === selectedId ? "bg-emerald-400/[0.08]" : ""}`}><span className="min-w-0"><span className="block truncate text-sm font-semibold text-slate-200">{playerLabel(player)}</span><span className="text-xs text-slate-500">{player.playing_role || "Player"}{player.is_playing_xi ? " · In XI" : " · Joins XI"}</span></span>{player.id === selectedId && <span className="text-emerald-300">✓</span>}</button>; })}{canAdd && <button type="button" disabled={busy || team.players.filter((player) => player.is_playing_xi).length >= maxPlayers} onClick={onAdd} className="mt-2 flex min-h-12 w-full items-center rounded-lg border border-emerald-400/20 bg-emerald-400/[0.06] px-3 text-left text-sm font-bold text-emerald-200 disabled:opacity-40">+ Add ‘{search.trim()}’ &amp; Select</button>}{error && <p role="alert" className="m-2 rounded-lg bg-rose-400/10 p-3 text-sm text-rose-200">{error}</p>}</div></section></div>;
}
