"use client";

import { useRouter } from "next/navigation";
import { useEffect, useRef, useState, type FormEvent } from "react";
import { createClient } from "@/lib/supabase/client";
import { uploadImage } from "@/lib/supabase/storage";
import PlayerAvatar from "@/components/common/PlayerAvatar";

export type PlayingRole = "Batter" | "Bowler" | "All-rounder" | "Wicketkeeper";
export type BattingStyle = "Right-hand bat" | "Left-hand bat";

export interface TeamRosterPlayer {
  id: string;
  full_name: string;
  jersey_number: number | null;
  avatar_url: string | null;
  batting_style: BattingStyle | null;
  bowling_style: string | null;
  playing_role: PlayingRole | null;
  is_captain: boolean;
}

interface TeamRosterManagerProps {
  teamId: string;
  ownerId: string | null;
  players: TeamRosterPlayer[];
}

const playingRoles: PlayingRole[] = ["Batter", "Bowler", "All-rounder", "Wicketkeeper"];
const battingStyles: BattingStyle[] = ["Right-hand bat", "Left-hand bat"];

const inputClassName = "min-h-11 w-full rounded-lg border border-white/10 bg-[#0B1120] px-3 text-white outline-none transition focus:border-emerald-400/60 focus:ring-2 focus:ring-emerald-400/10";

export default function TeamRosterManager({ teamId, ownerId, players }: TeamRosterManagerProps) {
  const router = useRouter();
  const [rosterPlayers, setRosterPlayers] = useState(players);
  const [fullName, setFullName] = useState("");
  const [jerseyNumber, setJerseyNumber] = useState("");
  const [playingRole, setPlayingRole] = useState<PlayingRole>("Batter");
  const [battingStyle, setBattingStyle] = useState<BattingStyle>("Right-hand bat");
  const [bowlingStyle, setBowlingStyle] = useState("");
  const [avatar, setAvatar] = useState<File | null>(null);
  const [errorMessage, setErrorMessage] = useState("");
  const [isSubmitting, setIsSubmitting] = useState(false);
  const [busyPlayerId, setBusyPlayerId] = useState<string | null>(null);
  const avatarInputRef = useRef<HTMLInputElement>(null);

  useEffect(() => setRosterPlayers(players), [players]);

  async function addPlayer(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    if (!ownerId) return;
    setErrorMessage("");
    setIsSubmitting(true);

    try {
      const supabase = createClient();
      const avatarUrl = avatar ? await uploadImage(avatar, "player-avatars") : null;
      const { data: player, error: playerError } = await supabase
        .from("players")
        .insert({
          full_name: fullName.trim(),
          jersey_number: jerseyNumber.trim() ? Number(jerseyNumber) : null,
          playing_role: playingRole,
          batting_style: battingStyle,
          bowling_style: bowlingStyle.trim() || null,
          avatar_url: avatarUrl,
          created_by: ownerId,
        })
        .select("id")
        .single();

      if (playerError) throw playerError;

      const { error: linkError } = await supabase
        .from("team_players")
        .insert({ team_id: teamId, player_id: player.id, is_captain: false });

      if (linkError) {
        await supabase.from("players").delete().eq("id", player.id);
        throw linkError;
      }

      setFullName("");
      setJerseyNumber("");
      setPlayingRole("Batter");
      setBattingStyle("Right-hand bat");
      setBowlingStyle("");
      setAvatar(null);
      setRosterPlayers((current) => [...current, {
        id: player.id,
        full_name: fullName.trim(),
        jersey_number: jerseyNumber.trim() ? Number(jerseyNumber) : null,
        avatar_url: avatarUrl,
        batting_style: battingStyle,
        bowling_style: bowlingStyle.trim() || null,
        playing_role: playingRole,
        is_captain: false,
      }]);
      if (avatarInputRef.current) avatarInputRef.current.value = "";
      router.refresh();
    } catch (error) {
      setErrorMessage(error instanceof Error ? error.message : "Could not add this player. Please try again.");
    } finally {
      setIsSubmitting(false);
    }
  }

  async function updatePlayerPhoto(player: TeamRosterPlayer, file?: File) {
    if (!ownerId || !file) return;
    setBusyPlayerId(player.id);
    setErrorMessage("");
    try {
      const avatarUrl = await uploadImage(file, "players", player.id);
      const { error } = await createClient().from("players").update({ avatar_url: avatarUrl }).eq("id", player.id);
      if (error) throw error;
      setRosterPlayers((current) => current.map((item) => item.id === player.id ? { ...item, avatar_url: avatarUrl } : item));
      router.refresh();
    } catch (error) {
      setErrorMessage(error instanceof Error ? error.message : "Could not update this player photo.");
    } finally {
      setBusyPlayerId(null);
    }
  }

  async function makeCaptain(playerId: string) {
    if (!ownerId) return;
    setBusyPlayerId(playerId);
    setErrorMessage("");
    try {
      const supabase = createClient();
      const { error: clearError } = await supabase
        .from("team_players")
        .update({ is_captain: false })
        .eq("team_id", teamId);
      if (clearError) throw clearError;

      const { error: captainError } = await supabase
        .from("team_players")
        .update({ is_captain: true })
        .eq("team_id", teamId)
        .eq("player_id", playerId);
      if (captainError) throw captainError;

      router.refresh();
    } catch (error) {
      setErrorMessage(error instanceof Error ? error.message : "Could not update the captain.");
    } finally {
      setBusyPlayerId(null);
    }
  }

  async function removePlayer(player: TeamRosterPlayer) {
    if (!ownerId) return;
    setBusyPlayerId(player.id);
    setErrorMessage("");
    try {
      const supabase = createClient();
      const { error } = await supabase
        .from("team_players")
        .delete()
        .eq("team_id", teamId)
        .eq("player_id", player.id);
      if (error) throw error;

      router.refresh();
    } catch (error) {
      setErrorMessage(error instanceof Error ? error.message : "Could not remove this player.");
    } finally {
      setBusyPlayerId(null);
    }
  }

  return (
    <section>
      <div className="mb-5 flex flex-wrap items-end justify-between gap-4">
        <div>
          <p className="text-xs font-bold uppercase tracking-[0.18em] text-[#10B981]">The squad</p>
      <h2 className="mt-2 text-2xl font-bold tracking-tight text-white">Team Squad <span className="text-base font-semibold text-slate-500">({rosterPlayers.length})</span></h2>
        </div>
      </div>

      {errorMessage && <p role="alert" className="mb-4 rounded-lg border border-rose-400/20 bg-rose-400/10 px-3 py-2.5 text-sm leading-5 text-rose-200">{errorMessage}</p>}

      {ownerId && (
        <form onSubmit={addPlayer} className="mb-6 rounded-2xl border border-emerald-400/20 bg-[#111a2b] p-5 sm:p-6">
          <h3 className="text-lg font-bold text-white">Add player</h3>
          <div className="mt-4 grid gap-4 sm:grid-cols-2">
            <label className="space-y-1.5 text-sm font-semibold text-slate-300">
              Full Name <span className="text-rose-300">*</span>
              <input required maxLength={100} value={fullName} onChange={(event) => setFullName(event.target.value)} className={inputClassName} placeholder="Player name" />
            </label>
            <label className="space-y-1.5 text-sm font-semibold text-slate-300">
              Jersey Number <span className="font-normal text-slate-500">(optional)</span>
              <input type="number" min={0} max={999} value={jerseyNumber} onChange={(event) => setJerseyNumber(event.target.value)} className={inputClassName} placeholder="Optional" />
            </label>
            <label className="space-y-1.5 text-sm font-semibold text-slate-300">
              Playing Role
              <select value={playingRole} onChange={(event) => setPlayingRole(event.target.value as PlayingRole)} className={inputClassName}>
                {playingRoles.map((role) => <option key={role} value={role}>{role}</option>)}
              </select>
            </label>
            <label className="space-y-1.5 text-sm font-semibold text-slate-300">
              Batting Style
              <select value={battingStyle} onChange={(event) => setBattingStyle(event.target.value as BattingStyle)} className={inputClassName}>
                {battingStyles.map((style) => <option key={style} value={style}>{style}</option>)}
              </select>
            </label>
            <label className="space-y-1.5 text-sm font-semibold text-slate-300">
              Bowling Style <span className="font-normal text-slate-500">(optional)</span>
              <input maxLength={80} value={bowlingStyle} onChange={(event) => setBowlingStyle(event.target.value)} className={inputClassName} placeholder="Right-arm fast" />
            </label>
            <label className="space-y-1.5 text-sm font-semibold text-slate-300">
              Avatar <span className="font-normal text-slate-500">(optional)</span>
              <input ref={avatarInputRef} type="file" accept="image/*" onChange={(event) => setAvatar(event.target.files?.[0] ?? null)} className="block min-h-11 w-full cursor-pointer rounded-lg border border-white/10 bg-[#0B1120] text-sm font-normal text-slate-400 file:mr-3 file:min-h-11 file:border-0 file:bg-white/[0.06] file:px-3 file:text-sm file:font-semibold file:text-slate-200" />
            </label>
          </div>
          <div className="mt-5 flex flex-col-reverse gap-3 border-t border-white/[0.07] pt-4 sm:flex-row sm:justify-end">
            <button type="submit" disabled={isSubmitting} className="min-h-10 rounded-lg bg-[#10B981] px-4 text-sm font-bold text-[#052016] transition hover:bg-emerald-400 disabled:opacity-60">{isSubmitting ? "Adding player…" : "Add Player"}</button>
          </div>
        </form>
      )}

      {rosterPlayers.length === 0 ? (
        <div className="rounded-2xl border border-dashed border-white/15 bg-white/[0.02] px-5 py-12 text-center">
          <h3 className="font-semibold text-white">No players in this squad yet</h3>
          <p className="mt-2 text-sm text-slate-400">{ownerId ? "Add players to start building your team." : "The team owner has not added players yet."}</p>
        </div>
      ) : (
        <div className="grid gap-3 md:grid-cols-2">
          {rosterPlayers.map((player) => (
            <article key={player.id} className="rounded-xl border border-white/10 bg-[#111a2b] p-4 sm:p-5">
              <div className="flex items-start gap-3">
                <PlayerAvatar src={player.avatar_url} name={player.full_name} className="h-12 w-12 shrink-0 rounded-xl border border-white/10" />
                <div className="min-w-0 flex-1">
                  <div className="flex flex-wrap items-center gap-2">
                    {player.jersey_number !== null && <span className="rounded-md border border-white/10 bg-[#0B1120] px-2 py-0.5 text-xs font-bold text-slate-300">#{player.jersey_number}</span>}
                    {player.is_captain && <span className="rounded-md border border-amber-400/20 bg-amber-400/10 px-2 py-0.5 text-[10px] font-bold uppercase tracking-wide text-amber-300">Captain (C)</span>}
                  </div>
                  <h3 className="mt-2 truncate font-bold text-white">{player.full_name}</h3>
                  <p className="mt-1 text-xs font-semibold text-emerald-300">{player.playing_role || "Player"}</p>
                </div>
              </div>
              <div className="mt-4 grid grid-cols-2 gap-3 border-t border-white/[0.07] pt-3 text-xs">
                <div><p className="text-slate-500">Batting</p><p className="mt-1 font-medium text-slate-300">{player.batting_style || "—"}</p></div>
                <div><p className="text-slate-500">Bowling</p><p className="mt-1 font-medium text-slate-300">{player.bowling_style || "—"}</p></div>
              </div>
              {ownerId && (
                <div className="mt-4 flex justify-end gap-2">
                  <label className={`inline-flex min-h-9 cursor-pointer items-center gap-1.5 rounded-lg border border-emerald-400/20 px-3 text-xs font-semibold text-emerald-200 transition hover:bg-emerald-400/10 ${busyPlayerId !== null ? "pointer-events-none opacity-50" : ""}`}>
                    <input type="file" accept="image/*" aria-label={`Upload photo for ${player.full_name}`} disabled={busyPlayerId !== null} onChange={(event) => { const file = event.target.files?.[0]; void updatePlayerPhoto(player, file); event.currentTarget.value = ""; }} className="sr-only" />
                    <span aria-hidden="true">📷</span>{busyPlayerId === player.id ? "Uploading…" : "Photo"}
                  </label>
                  {!player.is_captain && <button type="button" disabled={busyPlayerId !== null} onClick={() => void makeCaptain(player.id)} className="min-h-9 rounded-lg border border-amber-400/20 px-3 text-xs font-semibold text-amber-200 transition hover:bg-amber-400/10 disabled:opacity-50">{busyPlayerId === player.id ? "Saving…" : "Make Captain"}</button>}
                  <button type="button" disabled={busyPlayerId !== null} onClick={() => void removePlayer(player)} className="min-h-9 rounded-lg border border-rose-400/20 px-3 text-xs font-semibold text-rose-200 transition hover:bg-rose-400/10 disabled:opacity-50">{busyPlayerId === player.id ? "Saving…" : "Remove"}</button>
                </div>
              )}
            </article>
          ))}
        </div>
      )}
    </section>
  );
}
