"use client";

import { useRouter } from "next/navigation";
import { useEffect, useState, type FormEvent } from "react";
import { createClient } from "@/lib/supabase/client";
import type { OverlayThemeId } from "@/lib/overlayThemes";

export interface AvailableTeam {
  id: string;
  name: string;
  short_name: string | null;
}

type CricketFormat = "Tape Ball" | "Leather Ball";

interface MatchCreateFormProps {
  teams: AvailableTeam[];
  userId: string;
  initialTheme?: OverlayThemeId;
  tournamentId?: string;
  defaultOvers?: number;
}

const inputClassName = "min-h-11 w-full rounded-lg border border-white/10 bg-[#0B1120] px-3 text-white outline-none transition focus:border-emerald-400/60 focus:ring-2 focus:ring-emerald-400/10";

function localDateTimeNow() {
  const now = new Date();
  return new Date(now.getTime() - now.getTimezoneOffset() * 60_000).toISOString().slice(0, 16);
}

export default function MatchCreateForm({ teams, userId, initialTheme = "broadcast_blue", tournamentId, defaultOvers = 14 }: MatchCreateFormProps) {
  const router = useRouter();
  const [teamAId, setTeamAId] = useState("");
  const [teamBId, setTeamBId] = useState("");
  const [title, setTitle] = useState("");
  const [format, setFormat] = useState<CricketFormat>("Tape Ball");
  const [totalOvers, setTotalOvers] = useState(String(defaultOvers));
  const [maxPlayers, setMaxPlayers] = useState("11");
  const [matchDate, setMatchDate] = useState("");
  const [venue, setVenue] = useState("");
  const [rules, setRules] = useState({ wide_runs: 1, no_ball_runs: 1, free_hit_on_nb: true, last_man_standing: false });
  const [errorMessage, setErrorMessage] = useState("");
  const [isSubmitting, setIsSubmitting] = useState(false);

  useEffect(() => setMatchDate(localDateTimeNow()), []);

  async function handleSubmit(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    setErrorMessage("");
    const overs = Number(totalOvers);
    const playersPerSide = Number(maxPlayers);

    if (!teamAId || !teamBId || teamAId === teamBId) {
      setErrorMessage("Choose two different teams.");
      return;
    }
    if (!Number.isInteger(overs) || overs < 1 || !Number.isInteger(playersPerSide) || playersPerSide < 2 || playersPerSide > 15) {
      setErrorMessage("Overs must be at least 1 and players per side must be between 2 and 15.");
      return;
    }
    if (!matchDate || Number.isNaN(new Date(matchDate).getTime())) {
      setErrorMessage("Choose a valid match date and time.");
      return;
    }

    setIsSubmitting(true);
    try {
      const supabase = createClient();
      const { data: match, error: matchError } = await supabase.from("matches").insert({
        team_a_id: teamAId,
        team_b_id: teamBId,
        venue: venue.trim() || null,
        match_date: new Date(matchDate).toISOString(),
        cricket_format: format,
        total_overs: overs,
        rules_config: {
          ...rules,
          powerplay_overs: 3,
          match_title: title.trim() || null,
          max_players_per_side: playersPerSide,
        },
        status: "scheduled",
        scorer_id: userId,
        created_by: userId,
        tournament_id: tournamentId ?? null,
      }).select("id").single();
      if (matchError) throw matchError;

      const { error: overlayError } = await supabase.from("overlay_configs").insert({ match_id: match.id, theme: initialTheme });
      if (overlayError) {
        await supabase.from("matches").delete().eq("id", match.id);
        throw overlayError;
      }

      router.push(`/matches/${match.id}/setup`);
      router.refresh();
    } catch (error) {
      setErrorMessage(error instanceof Error ? error.message : "Could not create the match.");
    } finally {
      setIsSubmitting(false);
    }
  }

  if (teams.length < 2) {
    return <div className="mt-6 rounded-xl border border-amber-400/20 bg-amber-400/[0.06] p-4 text-sm leading-6 text-amber-100">Create at least two teams before scheduling a match. <a href="/teams" className="font-semibold underline underline-offset-4">Manage teams</a>.</div>;
  }

  return (
    <form onSubmit={handleSubmit} className="mt-6 space-y-4">
      <div className="grid gap-3 sm:grid-cols-2">
        <label className="space-y-1.5 text-xs font-semibold text-slate-400">Team A<select required value={teamAId} onChange={(event) => setTeamAId(event.target.value)} className={inputClassName}><option value="">Select Team A</option>{teams.map((team) => <option key={team.id} value={team.id} disabled={team.id === teamBId}>{team.name}{team.short_name ? ` (${team.short_name})` : ""}</option>)}</select></label>
        <label className="space-y-1.5 text-xs font-semibold text-slate-400">Team B<select required value={teamBId} onChange={(event) => setTeamBId(event.target.value)} className={inputClassName}><option value="">Select Team B</option>{teams.map((team) => <option key={team.id} value={team.id} disabled={team.id === teamAId}>{team.name}{team.short_name ? ` (${team.short_name})` : ""}</option>)}</select></label>
      </div>

      <label className="block space-y-1.5 text-xs font-semibold text-slate-400">Match Title <span className="font-normal">(optional)</span><input maxLength={80} value={title} onChange={(event) => setTitle(event.target.value)} className={inputClassName} placeholder="Friendly" /></label>

      <div className="grid gap-3 sm:grid-cols-2">
        <label className="space-y-1.5 text-xs font-semibold text-slate-400">Date &amp; Time<input required type="datetime-local" value={matchDate} onChange={(event) => setMatchDate(event.target.value)} className={inputClassName} /></label>
        <label className="space-y-1.5 text-xs font-semibold text-slate-400">Venue<input maxLength={120} value={venue} onChange={(event) => setVenue(event.target.value)} className={inputClassName} placeholder="Kalapathor" /></label>
      </div>

      <div className="grid gap-3 sm:grid-cols-3">
        <label className="space-y-1.5 text-xs font-semibold text-slate-400">Ball Type<select value={format} onChange={(event) => setFormat(event.target.value as CricketFormat)} className={inputClassName}><option>Tape Ball</option><option>Leather Ball</option></select></label>
        <label className="space-y-1.5 text-xs font-semibold text-slate-400">Overs<input required type="number" min={1} max={100} value={totalOvers} onChange={(event) => setTotalOvers(event.target.value)} className={inputClassName} /></label>
        <label className="space-y-1.5 text-xs font-semibold text-slate-400">Max Players / Side<input required type="number" min={2} max={15} value={maxPlayers} onChange={(event) => setMaxPlayers(event.target.value)} className={inputClassName} /></label>
      </div>

      <details className="rounded-xl border border-white/10 bg-[#0B1120]/60">
        <summary className="cursor-pointer px-4 py-3 text-sm font-semibold text-slate-200">Advanced Rules</summary>
        <div className="grid gap-3 border-t border-white/[0.07] p-4 sm:grid-cols-2">
          <label className="space-y-1.5 text-xs font-semibold text-slate-400">Wide Runs<input type="number" min={0} max={10} value={rules.wide_runs} onChange={(event) => setRules((current) => ({ ...current, wide_runs: Number(event.target.value) }))} className={inputClassName} /></label>
          <label className="space-y-1.5 text-xs font-semibold text-slate-400">No-Ball Runs<input type="number" min={0} max={10} value={rules.no_ball_runs} onChange={(event) => setRules((current) => ({ ...current, no_ball_runs: Number(event.target.value) }))} className={inputClassName} /></label>
          <ToggleRule label="Free Hit on No-Ball" checked={rules.free_hit_on_nb} onChange={(checked) => setRules((current) => ({ ...current, free_hit_on_nb: checked }))} />
          <ToggleRule label="Last Man Standing" checked={rules.last_man_standing} onChange={(checked) => setRules((current) => ({ ...current, last_man_standing: checked }))} />
        </div>
      </details>

      {errorMessage && <p role="alert" className="rounded-lg border border-rose-400/20 bg-rose-400/10 px-3 py-2.5 text-sm text-rose-200">{errorMessage}</p>}
      <button type="submit" disabled={isSubmitting} className="inline-flex min-h-12 w-full items-center justify-center rounded-lg bg-[#10B981] px-5 text-sm font-black text-[#052016] transition hover:bg-emerald-400 disabled:opacity-60">{isSubmitting ? "Saving match…" : "Save Match"}</button>
    </form>
  );
}

function ToggleRule({ label, checked, onChange }: { label: string; checked: boolean; onChange: (checked: boolean) => void }) {
  return <label className="flex min-h-11 items-center justify-between gap-3 rounded-lg border border-white/10 bg-[#111a2b] px-3 text-sm font-medium text-slate-300">{label}<input type="checkbox" checked={checked} onChange={(event) => onChange(event.target.checked)} className="h-4 w-4 accent-emerald-500" /></label>;
}
