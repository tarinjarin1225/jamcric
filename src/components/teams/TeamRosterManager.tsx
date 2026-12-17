"use client";

import Link from "next/link";
import { useRouter } from "next/navigation";
import { useEffect, useRef, useState, type ChangeEvent, type FormEvent } from "react";
import { createClient } from "@/lib/supabase/client";
import { uploadImage } from "@/lib/supabase/storage";
import PlayerAvatar from "@/components/common/PlayerAvatar";

export type PlayingRole = "Batter" | "Bowler" | "All-rounder" | "Wicketkeeper";
export type BattingStyle = "Right-hand bat" | "Left-hand bat";
export interface TeamRosterPlayer {
  id: string;
  full_name: string;
  player_code: string;
  created_by: string | null;
  added_by: string | null;
  jersey_number: number | null;
  avatar_url: string | null;
  batting_style: BattingStyle | null;
  bowling_style: string | null;
  playing_role: PlayingRole | null;
  is_captain: boolean;
}
interface PlayerSearchResult { id: string; full_name: string; player_code: string; created_by: string | null; jersey_number: number | null; avatar_url: string | null; batting_style: BattingStyle | null; bowling_style: string | null; playing_role: PlayingRole | null }

interface Props { teamId: string; currentUserId: string | null; players: TeamRosterPlayer[] }
const playingRoles: PlayingRole[] = ["Batter", "Bowler", "All-rounder", "Wicketkeeper"];
const battingStyles: BattingStyle[] = ["Right-hand bat", "Left-hand bat"];
const inputClass = "min-h-11 w-full rounded-lg border border-white/10 bg-[#0B1120] px-3 text-white outline-none transition focus:border-emerald-400/60 focus:ring-2 focus:ring-emerald-400/10";

export default function TeamRosterManager({ teamId, currentUserId, players }: Props) {
  const router = useRouter();
  const [rosterPlayers, setRosterPlayers] = useState(players);
  const [query, setQuery] = useState("");
  const [results, setResults] = useState<PlayerSearchResult[]>([]);
  const [fullName, setFullName] = useState("");
  const [jerseyNumber, setJerseyNumber] = useState("");
  const [playingRole, setPlayingRole] = useState<PlayingRole>("Batter");
  const [battingStyle, setBattingStyle] = useState<BattingStyle>("Right-hand bat");
  const [bowlingStyle, setBowlingStyle] = useState("");
  const [avatar, setAvatar] = useState<File | null>(null);
  const [errorMessage, setErrorMessage] = useState("");
  const [isSubmitting, setIsSubmitting] = useState(false);
  const [busyPlayerId, setBusyPlayerId] = useState<string | null>(null);
  const [playerMenuId, setPlayerMenuId] = useState<string | null>(null);
  const [deletePlayerTarget, setDeletePlayerTarget] = useState<TeamRosterPlayer | null>(null);
  const avatarInputRef = useRef<HTMLInputElement>(null);

  useEffect(() => setRosterPlayers(players), [players]);

  useEffect(() => {
    const term = query.trim();
    if (!term) { setResults([]); return; }
    const timeout = window.setTimeout(async () => {
      const supabase = createClient();
      const select = "id, full_name, player_code, created_by, jersey_number, avatar_url, batting_style, bowling_style, playing_role";
      const [byName, byCode] = await Promise.all([
        supabase.from("players").select(select).ilike("full_name", `%${term}%`).limit(8),
        supabase.from("players").select(select).ilike("player_code", `%${term}%`).limit(8),
      ]);
      const unique = new Map<string, PlayerSearchResult>();
      for (const player of [...(byName.data ?? []), ...(byCode.data ?? [])] as PlayerSearchResult[]) unique.set(player.id, player);
      setResults(Array.from(unique.values()).filter((player) => !rosterPlayers.some((rosterPlayer) => rosterPlayer.id === player.id)));
    }, 250);
    return () => window.clearTimeout(timeout);
  }, [query, rosterPlayers]);

  async function attachExisting(player: PlayerSearchResult) {
    if (!currentUserId) return;
    if (rosterPlayers.some((entry) => entry.id === player.id)) { setErrorMessage("That player is already in this team."); return; }
    setBusyPlayerId(player.id); setErrorMessage("");
    try {
      const { error } = await createClient().from("team_players").insert({ team_id: teamId, player_id: player.id, is_captain: false, added_by: currentUserId });
      if (error) throw error;
      setQuery(""); setResults([]); router.refresh();
    } catch (cause) { setErrorMessage(cause instanceof Error ? cause.message : "Could not add this player to the team."); }
    finally { setBusyPlayerId(null); }
  }

  async function addPlayer(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    if (!currentUserId) return;
    setErrorMessage(""); setIsSubmitting(true);
    try {
      const supabase = createClient();
      const normalizedName = fullName.trim();
      const { data: duplicate, error: duplicateError } = await supabase.from("players")
        .select("id, full_name, player_code, created_by, jersey_number, avatar_url, batting_style, bowling_style, playing_role")
        .ilike("full_name", normalizedName).limit(1).maybeSingle();
      if (duplicateError) throw duplicateError;
      if (duplicate) {
        await attachExisting(duplicate as PlayerSearchResult);
        setFullName("");
        return;
      }

      const avatarUrl = avatar ? await uploadImage(avatar, "player-avatars") : null;
      const { data: player, error: playerError } = await supabase.from("players").insert({
        full_name: normalizedName,
        jersey_number: jerseyNumber.trim() ? Number(jerseyNumber) : null,
        playing_role: playingRole,
        batting_style: battingStyle,
        bowling_style: bowlingStyle.trim() || null,
        avatar_url: avatarUrl,
        created_by: currentUserId,
      }).select("id, full_name, player_code, created_by, jersey_number, avatar_url, batting_style, bowling_style, playing_role").single();
      if (playerError) throw playerError;
      const { error: linkError } = await supabase.from("team_players").insert({ team_id: teamId, player_id: player.id, is_captain: false, added_by: currentUserId });
      if (linkError) {
        await supabase.from("players").delete().eq("id", player.id);
        throw linkError;
      }
      setFullName(""); setJerseyNumber(""); setPlayingRole("Batter"); setBattingStyle("Right-hand bat"); setBowlingStyle(""); setAvatar(null);
      if (avatarInputRef.current) avatarInputRef.current.value = "";
      router.refresh();
    } catch (cause) { setErrorMessage(cause instanceof Error ? cause.message : "Could not add this player. Please try again."); }
    finally { setIsSubmitting(false); }
  }

  async function updatePlayerPhoto(player: TeamRosterPlayer, file?: File) {
    if (!currentUserId || player.created_by !== currentUserId || !file) return;
    setBusyPlayerId(player.id); setErrorMessage("");
    try {
      const avatarUrl = await uploadImage(file, "players", player.id);
      const { error } = await createClient().from("players").update({ avatar_url: avatarUrl }).eq("id", player.id);
      if (error) throw error;
      setRosterPlayers((current) => current.map((item) => item.id === player.id ? { ...item, avatar_url: avatarUrl } : item));
      router.refresh();
    } catch (cause) { setErrorMessage(cause instanceof Error ? cause.message : "Could not update this player photo."); }
    finally { setBusyPlayerId(null); }
  }

  async function makeCaptain(player: TeamRosterPlayer) {
    if (!currentUserId || player.added_by !== currentUserId) return;
    const otherCaptain = rosterPlayers.find((item) => item.is_captain && item.added_by !== currentUserId);
    if (otherCaptain) { setErrorMessage("The current captain was added by another scorer and cannot be changed from this account."); return; }
    setBusyPlayerId(player.id); setErrorMessage("");
    try {
      const supabase = createClient();
      const { error: clearError } = await supabase.from("team_players").update({ is_captain: false }).eq("team_id", teamId).eq("added_by", currentUserId);
      if (clearError) throw clearError;
      const { error } = await supabase.from("team_players").update({ is_captain: true }).eq("team_id", teamId).eq("player_id", player.id).eq("added_by", currentUserId);
      if (error) throw error;
      router.refresh();
    } catch (cause) { setErrorMessage(cause instanceof Error ? cause.message : "Could not update the captain."); }
    finally { setBusyPlayerId(null); }
  }

  async function removePlayer(player: TeamRosterPlayer) {
    if (!currentUserId || player.added_by !== currentUserId) return;
    setBusyPlayerId(player.id); setErrorMessage("");
    try {
      const { error } = await createClient().from("team_players").delete().eq("team_id", teamId).eq("player_id", player.id).eq("added_by", currentUserId);
      if (error) throw error;
      setRosterPlayers((current) => current.filter((item) => item.id !== player.id));
      router.refresh();
    } catch (cause) { setErrorMessage(cause instanceof Error ? cause.message : "Could not remove this player from the team."); }
    finally { setBusyPlayerId(null); }
  }

  async function deletePlayerCompletely(player: TeamRosterPlayer) {
    if (!currentUserId || player.created_by !== currentUserId) return;
    setBusyPlayerId(player.id); setErrorMessage("");
    try {
      const { error } = await createClient().from("players").delete().eq("id", player.id).eq("created_by", currentUserId);
      if (error) throw error;
      setRosterPlayers((current) => current.filter((item) => item.id !== player.id));
      setDeletePlayerTarget(null); setPlayerMenuId(null); router.refresh();
    } catch (cause) { setErrorMessage(cause instanceof Error ? cause.message : "Could not delete this player."); }
    finally { setBusyPlayerId(null); }
  }

  return <section>
    <div className="mb-5"><p className="text-xs font-bold uppercase tracking-[0.18em] text-[#10B981]">The squad</p><h2 className="mt-2 text-2xl font-bold tracking-tight text-white">Team Squad <span className="text-base font-semibold text-slate-500">({rosterPlayers.length})</span></h2></div>
    {errorMessage && <p role="alert" className="mb-4 rounded-lg border border-rose-400/20 bg-rose-400/10 px-3 py-2.5 text-sm leading-5 text-rose-200">{errorMessage}</p>}

    {currentUserId ? <div className="mb-5 rounded-2xl border border-emerald-400/20 bg-[#111a2b] p-4 sm:p-5">
      <h3 className="font-bold text-white">Add an existing global player</h3><p className="mt-1 text-xs text-slate-400">Search by player name or registry code. Already listed players are excluded.</p>
      <input value={query} onChange={(event) => setQuery(event.target.value)} className={`${inputClass} mt-3`} placeholder="Search name or JC-1001" aria-label="Search global players by name or player code" />
      {query.trim() && <div className="mt-2 max-h-56 overflow-y-auto rounded-xl border border-white/10 bg-[#0B1120]">{results.length ? results.map((player) => <button key={player.id} type="button" disabled={busyPlayerId !== null} onClick={() => void attachExisting(player)} className="flex w-full items-center justify-between gap-3 border-b border-white/[0.06] px-3 py-2.5 text-left last:border-0 hover:bg-white/[0.04] disabled:opacity-50"><span className="truncate text-sm font-semibold text-white">{player.full_name}</span><span className="shrink-0 rounded-md border border-emerald-400/20 bg-emerald-400/10 px-2 py-1 text-[10px] font-black text-emerald-200">{player.player_code}</span></button>) : <p className="p-3 text-sm text-slate-500">No matching global players. You can create a new player below.</p>}</div>}
    </div> : <p className="mb-5 rounded-xl border border-white/10 bg-white/[0.03] p-3 text-sm text-slate-400"><a href="/login" className="font-semibold text-emerald-300">Sign in</a> to add a player to this team.</p>}

    {currentUserId && <form onSubmit={addPlayer} className="mb-6 rounded-2xl border border-emerald-400/20 bg-[#111a2b] p-5 sm:p-6">
      <h3 className="text-lg font-bold text-white">Create a new global player</h3>
      <div className="mt-4 grid gap-4 sm:grid-cols-2">
        <label className="space-y-1.5 text-sm font-semibold text-slate-300">Full Name<input required maxLength={100} value={fullName} onChange={(event) => setFullName(event.target.value)} className={inputClass} placeholder="Player name" /></label>
        <label className="space-y-1.5 text-sm font-semibold text-slate-300">Jersey Number <span className="font-normal text-slate-500">(optional)</span><input type="number" min={0} max={999} value={jerseyNumber} onChange={(event) => setJerseyNumber(event.target.value)} className={inputClass} placeholder="Optional" /></label>
        <label className="space-y-1.5 text-sm font-semibold text-slate-300">Playing Role<select value={playingRole} onChange={(event) => setPlayingRole(event.target.value as PlayingRole)} className={inputClass}>{playingRoles.map((role) => <option key={role} value={role}>{role}</option>)}</select></label>
        <label className="space-y-1.5 text-sm font-semibold text-slate-300">Batting Style<select value={battingStyle} onChange={(event) => setBattingStyle(event.target.value as BattingStyle)} className={inputClass}>{battingStyles.map((style) => <option key={style} value={style}>{style}</option>)}</select></label>
        <label className="space-y-1.5 text-sm font-semibold text-slate-300">Bowling Style <span className="font-normal text-slate-500">(optional)</span><input maxLength={80} value={bowlingStyle} onChange={(event) => setBowlingStyle(event.target.value)} className={inputClass} placeholder="Right-arm fast" /></label>
        <label className="space-y-1.5 text-sm font-semibold text-slate-300">Avatar <span className="font-normal text-slate-500">(optional)</span><input ref={avatarInputRef} type="file" accept="image/*" onChange={(event: ChangeEvent<HTMLInputElement>) => setAvatar(event.target.files?.[0] ?? null)} className="block min-h-11 w-full cursor-pointer rounded-lg border border-white/10 bg-[#0B1120] text-sm text-slate-400 file:mr-4 file:min-h-11 file:border-0 file:bg-white/[0.06] file:px-3 file:text-sm file:font-semibold file:text-slate-200" /></label>
      </div>
      <div className="mt-5 flex justify-end border-t border-white/[0.07] pt-4"><button type="submit" disabled={isSubmitting} className="min-h-10 rounded-lg bg-[#10B981] px-4 text-sm font-bold text-[#052016] hover:bg-emerald-400 disabled:opacity-60">{isSubmitting ? "Adding player…" : "Create Player & Add to Team"}</button></div>
    </form>}

    {rosterPlayers.length === 0 ? <div className="rounded-2xl border border-dashed border-white/15 bg-white/[0.02] px-5 py-12 text-center"><h3 className="font-semibold text-white">No players in this squad yet</h3><p className="mt-2 text-sm text-slate-400">{currentUserId ? "Search the registry or create a player to build this squad." : "The team has not added players yet."}</p></div> : <div className="grid gap-3 md:grid-cols-2">
      {rosterPlayers.map((player) => <article key={player.id} className="rounded-xl border border-white/10 bg-[#111a2b] p-4 sm:p-5"><div className="flex items-start gap-3"><PlayerAvatar src={player.avatar_url} name={player.full_name} className="h-12 w-12 shrink-0 rounded-xl border border-white/10" /><div className="min-w-0 flex-1"><div className="flex flex-wrap items-center gap-2"><Link href={`/players/${encodeURIComponent(player.player_code)}`} className="rounded-md border border-amber-300/25 bg-amber-300/10 px-2 py-0.5 text-[10px] font-black text-amber-200 hover:border-amber-200 hover:text-amber-100">{player.player_code}</Link>{player.jersey_number !== null && <span className="rounded-md border border-white/10 bg-[#0B1120] px-2 py-0.5 text-xs font-bold text-slate-300">#{player.jersey_number}</span>}{player.is_captain && <span className="rounded-md border border-amber-400/20 bg-amber-400/10 px-2 py-0.5 text-[10px] font-bold uppercase tracking-wide text-amber-300">Captain (C)</span>}</div><h3 className="mt-2 truncate font-bold text-white"><Link href={`/players/${encodeURIComponent(player.player_code)}`} className="transition hover:text-amber-200 hover:underline">{player.full_name}</Link></h3><p className="mt-1 text-xs font-semibold text-emerald-300">{player.playing_role || "Player"}</p></div></div>
        <div className="mt-4 grid grid-cols-2 gap-3 border-t border-white/[0.07] pt-3 text-xs"><div><p className="text-slate-500">Batting</p><p className="mt-1 font-medium text-slate-300">{player.batting_style || "—"}</p></div><div><p className="text-slate-500">Bowling</p><p className="mt-1 font-medium text-slate-300">{player.bowling_style || "—"}</p></div></div>
        <div className="mt-3 flex items-center justify-between gap-3">{currentUserId && player.added_by !== currentUserId ? <span className="text-[10px] text-slate-500">🔒 Added by another scorer</span> : <span />}{currentUserId && (player.created_by === currentUserId || player.added_by === currentUserId) && <div className="flex gap-2">{player.created_by === currentUserId && <label className={`inline-flex min-h-8 cursor-pointer items-center rounded-lg border border-emerald-400/20 px-2.5 text-[10px] font-semibold text-emerald-200 ${busyPlayerId ? "pointer-events-none opacity-50" : ""}`}><input type="file" accept="image/*" aria-label={`Upload photo for ${player.full_name}`} disabled={busyPlayerId !== null} onChange={(event) => { const file = event.target.files?.[0]; void updatePlayerPhoto(player, file); event.currentTarget.value = ""; }} className="sr-only" />{busyPlayerId === player.id ? "Uploading…" : "Edit photo"}</label>}{player.added_by === currentUserId && !player.is_captain && <button type="button" disabled={busyPlayerId !== null} onClick={() => void makeCaptain(player)} className="min-h-8 rounded-lg border border-amber-400/20 px-2.5 text-[10px] font-semibold text-amber-200 disabled:opacity-50">Captain</button>}{player.added_by === currentUserId && <button type="button" disabled={busyPlayerId !== null} onClick={() => void removePlayer(player)} className="min-h-8 rounded-lg border border-rose-400/20 px-2.5 text-[10px] font-semibold text-rose-200 disabled:opacity-50">Remove</button>}{player.created_by === currentUserId && <div className="relative"><button type="button" aria-label={`Player management menu for ${player.full_name}`} aria-expanded={playerMenuId === player.id} onClick={() => setPlayerMenuId((current) => current === player.id ? null : player.id)} className="grid h-8 w-8 place-items-center rounded-lg border border-white/10 text-lg text-slate-300 hover:border-amber-300/30 hover:text-amber-200">⋮</button>{playerMenuId === player.id && <div className="absolute bottom-9 right-0 z-20 w-52 rounded-xl border border-white/10 bg-[#111a35] p-1.5 shadow-xl"><button type="button" onClick={() => setDeletePlayerTarget(player)} className="min-h-10 w-full rounded-lg px-3 text-left text-xs font-bold text-rose-300 hover:bg-rose-400/10">Delete Player Completely</button></div>}</div>}</div>}</div>
      </article>)}
    </div>}
    {deletePlayerTarget && <div className="fixed inset-0 z-[110] grid place-items-center bg-black/75 p-4" onMouseDown={(event) => { if (event.target === event.currentTarget && !busyPlayerId) setDeletePlayerTarget(null); }}><section role="alertdialog" aria-modal="true" aria-labelledby="delete-player-title" className="w-full max-w-md rounded-2xl border border-rose-300/25 bg-[#101a35] p-5 shadow-2xl"><p className="text-[10px] font-black uppercase tracking-[0.18em] text-rose-300">Permanent action</p><h2 id="delete-player-title" className="mt-2 text-xl font-black text-white">Delete {deletePlayerTarget.full_name} completely?</h2><p className="mt-3 text-sm leading-6 text-slate-300">This permanently removes the player profile, team memberships, and linked match scorecard records. This action cannot be undone.</p><div className="mt-5 flex justify-end gap-2"><button type="button" disabled={busyPlayerId !== null} onClick={() => setDeletePlayerTarget(null)} className="min-h-10 rounded-lg border border-white/10 px-4 text-sm font-bold text-slate-200">Cancel</button><button type="button" disabled={busyPlayerId !== null} onClick={() => void deletePlayerCompletely(deletePlayerTarget)} className="min-h-10 rounded-lg bg-rose-500 px-4 text-sm font-black text-white disabled:opacity-50">{busyPlayerId === deletePlayerTarget.id ? "Deleting…" : "Delete Player"}</button></div></section></div>}
  </section>;
}
