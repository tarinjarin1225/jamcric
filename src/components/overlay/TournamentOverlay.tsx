"use client";

import { useCallback, useEffect, useState } from "react";
import BroadcastOverlay from "@/components/overlay/BroadcastOverlay";
import { createPublicClient } from "@/lib/supabase/public";
import { calculateTournamentStats, type TournamentBall, type TournamentInnings, type TournamentMatch, type TournamentPlayer, type TournamentTeam } from "@/lib/tournamentStats";

type OverlayMode = "live_score" | "point_table" | "top_batsmen" | "top_bowlers" | "most_sixes" | "most_fours";
type OverlayState = { name: string; mode: OverlayMode; activeMatchId: string | null; teams: TournamentTeam[]; matches: TournamentMatch[]; innings: TournamentInnings[]; balls: TournamentBall[]; players: TournamentPlayer[] };
type LinkedTeam = { tournament_id: string; team_id: string };
type PlayerJoin = { team_id: string; player_id: string; players: { id: string; full_name: string } | Array<{ id: string; full_name: string }> | null };

const modeTitles: Record<OverlayMode, string> = { live_score: "Live Score", point_table: "Championship Standings", top_batsmen: "Top Batsmen", top_bowlers: "Top Bowlers", most_sixes: "Most Sixes", most_fours: "Most Fours" };

export default function TournamentOverlay({ tournamentId }: { tournamentId: string }) {
  const [data, setData] = useState<OverlayState | null>(null);
  const [loading, setLoading] = useState(true);

  const refresh = useCallback(async () => {
    const supabase = createPublicClient();
    const { data: tournament } = await supabase.from("tournaments").select("id, name, overlay_mode, active_match_id").eq("id", tournamentId).maybeSingle();
    if (!tournament) { setLoading(false); return; }
    const { data: links } = await supabase.from("tournament_teams").select("tournament_id, team_id").eq("tournament_id", tournamentId);
    const teamIds = ((links ?? []) as LinkedTeam[]).map((link) => link.team_id);
    const [{ data: teamRows }, { data: matchRows }] = await Promise.all([
      teamIds.length ? supabase.from("teams").select("id, name, short_name").in("id", teamIds) : Promise.resolve({ data: [] }),
      supabase.from("matches").select("id, status, winner_team_id, result_summary, team_a_id, team_b_id, match_date, venue, total_overs, balls_per_over").eq("tournament_id", tournamentId).order("match_date", { ascending: false }),
    ]);
    const teams = (teamRows ?? []) as Array<{ id: string; name: string; short_name: string | null }>;
    const teamNames = new Map(teams.map((team) => [team.id, team.short_name || team.name]));
    const matches: TournamentMatch[] = ((matchRows ?? []) as Array<{ id: string; status: string; winner_team_id: string | null; result_summary: string | null; team_a_id: string; team_b_id: string; match_date: string | null; venue: string | null; total_overs: number; balls_per_over: number | null }>).map((match) => ({ ...match, winnerTeamId: match.winner_team_id, resultSummary: match.result_summary, teamAId: match.team_a_id, teamBId: match.team_b_id, teamA: teamNames.get(match.team_a_id) ?? "Team A", teamB: teamNames.get(match.team_b_id) ?? "Team B", matchDate: match.match_date, totalOvers: match.total_overs, ballsPerOver: match.balls_per_over }));
    let innings: TournamentInnings[] = [];
    let balls: TournamentBall[] = [];
    let players: TournamentPlayer[] = [];
    if (matches.length) {
      const { data: inningsRows } = await supabase.from("innings").select("id, match_id, innings_number, batting_team_id, bowling_team_id, total_runs, wickets, legal_balls").in("match_id", matches.map((match) => match.id));
      innings = (inningsRows ?? []) as TournamentInnings[];
      if (innings.length) {
        const { data: ballRows } = await supabase.from("ball_events").select("id, innings_id, striker_id, bowler_id, runs_off_bat, extra_runs, extra_type, is_legal_delivery, is_wicket, dismissal_type, dismissed_player_id, is_deleted").in("innings_id", innings.map((row) => row.id));
        balls = (ballRows ?? []) as TournamentBall[];
      }
    }
    if (teamIds.length) {
      const { data: playerRows } = await supabase.from("team_players").select("team_id, player_id, players(id, full_name)").in("team_id", teamIds);
      players = ((playerRows ?? []) as PlayerJoin[]).flatMap((row) => {
        const player = Array.isArray(row.players) ? row.players[0] : row.players;
        return player ? [{ id: player.id, name: player.full_name, teamId: row.team_id }] : [];
      });
    }
    setData({ name: tournament.name, mode: tournament.overlay_mode as OverlayMode, activeMatchId: tournament.active_match_id, teams: teams.map((team) => ({ id: team.id, name: team.name, shortName: team.short_name })), matches, innings, balls, players });
    setLoading(false);
  }, [tournamentId]);

  useEffect(() => {
    const supabase = createPublicClient();
    void refresh();
    const channel = supabase.channel(`tournament-overlay-${tournamentId}`)
      .on("postgres_changes", { event: "*", schema: "public", table: "tournaments", filter: `id=eq.${tournamentId}` }, () => { void refresh(); })
      .subscribe();
    return () => { void supabase.removeChannel(channel); };
  }, [refresh, tournamentId]);

  if (loading) return <div className="grid min-h-screen place-items-center bg-transparent text-xs font-bold uppercase tracking-[0.2em] text-amber-200/70">Connecting to tournament feed…</div>;
  if (!data) return <div className="grid min-h-screen place-items-center bg-transparent text-sm text-amber-100">Tournament feed is unavailable.</div>;
  if (data.mode === "live_score" && data.activeMatchId) return <BroadcastOverlay matchId={data.activeMatchId} />;

  const stats = calculateTournamentStats(data.teams, data.matches, data.innings, data.balls, data.players);
  const mode = data.mode === "live_score" ? "point_table" : data.mode;

  return <main className="pointer-events-none fixed inset-0 flex items-center justify-center overflow-hidden bg-transparent p-5 text-white sm:p-10">
    <section key={mode} className="w-full max-w-6xl animate-[tournament-in_.55s_ease-out] border border-amber-300/50 bg-[#09122a]/95 shadow-[0_28px_90px_rgba(0,0,0,.55)]">
      <header className="flex items-center justify-between border-b-2 border-amber-300/80 bg-[linear-gradient(100deg,#101a3a,#202950_55%,#11182e)] px-5 py-4 sm:px-8 sm:py-6">
        <div><p className="text-[10px] font-black uppercase tracking-[0.32em] text-amber-300">JamCric Championship</p><h1 className="mt-1 text-2xl font-black tracking-wide text-white sm:text-4xl">{data.name}</h1></div>
        <div className="text-right"><p className="text-[9px] font-black uppercase tracking-[0.22em] text-amber-100/60">Tournament graphic</p><p className="mt-1 text-sm font-black uppercase tracking-[0.16em] text-amber-200 sm:text-lg">{modeTitles[mode]}</p></div>
      </header>
      <div className="bg-[linear-gradient(115deg,rgba(15,25,55,.98),rgba(8,13,30,.97))] p-4 sm:p-7">
        {mode === "point_table" && <table className="w-full text-left"><thead><tr>{["POS", "TEAM", "P", "W", "L", "T/NR", "PTS", "NRR"].map((label) => <th key={label} className="border-b border-amber-200/25 px-2 py-3 text-[9px] font-black tracking-[0.16em] text-amber-200/70 sm:px-4 sm:text-xs">{label}</th>)}</tr></thead><tbody>{stats.pointTable.map((row, index) => <tr key={row.teamId} className="border-b border-white/[0.07]"><td className="px-2 py-3 text-xs font-black text-amber-300 sm:px-4 sm:py-4 sm:text-base">{String(index + 1).padStart(2, "0")}</td><td className="px-2 py-3 text-xs font-black text-white sm:px-4 sm:py-4 sm:text-lg">{row.team}</td><td className="px-2 py-3 text-xs text-slate-200 sm:px-4 sm:py-4">{row.played}</td><td className="px-2 py-3 text-xs text-emerald-200 sm:px-4 sm:py-4">{row.won}</td><td className="px-2 py-3 text-xs text-slate-300 sm:px-4 sm:py-4">{row.lost}</td><td className="px-2 py-3 text-xs text-slate-300 sm:px-4 sm:py-4">{row.tied}</td><td className="px-2 py-3 text-sm font-black text-amber-200 sm:px-4 sm:py-4 sm:text-lg">{row.points}</td><td className="px-2 py-3 text-xs font-bold text-white sm:px-4 sm:py-4">{row.nrr >= 0 ? "+" : ""}{row.nrr.toFixed(3)}</td></tr>)}</tbody></table>}
        {(mode === "top_batsmen" || mode === "most_sixes" || mode === "most_fours") && <Leaderboard title="BATSMEN" headers={["PLAYER", "TEAM", "INN", "RUNS", "AVG", "SR", "4s", "6s"]} rows={(mode === "most_sixes" ? stats.mostSixes : mode === "most_fours" ? stats.mostFours : stats.batting).slice(0, 5).map((row) => [row.player, row.team, String(row.innings), String(row.runs), row.average.toFixed(1), row.strikeRate.toFixed(1), String(row.fours), String(row.sixes)])} />}
        {mode === "top_bowlers" && <Leaderboard title="BOWLERS" headers={["PLAYER", "TEAM", "OVERS", "WICKETS", "ECON", "BBI"]} rows={stats.bowling.slice(0, 5).map((row) => [row.player, row.team, `${Math.floor(row.balls / 6)}.${row.balls % 6}`, String(row.wickets), row.economy.toFixed(2), `${row.bestWickets}/${row.bestRuns}`])} />}
        {data.matches.length === 0 && mode !== "point_table" && <p className="py-10 text-center text-lg text-slate-300">Tournament stats will appear when play begins.</p>}
      </div>
      <footer className="flex items-center justify-between bg-amber-300 px-5 py-2.5 text-[9px] font-black uppercase tracking-[0.22em] text-[#1b1730] sm:px-8 sm:text-xs"><span>JamCric · Your Cricket. Your Score. Your Game.</span><span>Live Tournament Feed</span></footer>
    </section>
    <style jsx global>{`@keyframes tournament-in { from { opacity: 0; transform: translateY(18px) scale(.985); } to { opacity: 1; transform: translateY(0) scale(1); } }`}</style>
  </main>;
}

function Leaderboard({ title, headers, rows }: { title: string; headers: string[]; rows: string[][] }) {
  return <>
    <div className="mb-4 flex items-center gap-3"><span className="h-7 w-1 bg-amber-300" /><h2 className="text-xl font-black tracking-[0.2em] text-white">{title} · TOP 5</h2></div>
    <table className="w-full text-left"><thead><tr><th className="border-b border-amber-200/25 px-2 py-3 text-[9px] font-black tracking-[0.14em] text-amber-200/70 sm:px-4 sm:text-xs">#</th>{headers.map((label) => <th key={label} className="border-b border-amber-200/25 px-2 py-3 text-[9px] font-black tracking-[0.14em] text-amber-200/70 sm:px-4 sm:text-xs">{label}</th>)}</tr></thead><tbody>{rows.map((row, index) => <tr key={`${row[0]}-${index}`} className="border-b border-white/[0.07]"><td className="px-2 py-3 text-[10px] font-black text-slate-500 sm:px-4">{String(index + 1).padStart(2, "0")}</td>{row.map((value, cell) => <td key={cell} className={`px-2 py-3 text-xs sm:px-4 sm:py-4 ${cell === 0 ? "font-black text-white sm:text-base" : cell === 3 ? "font-black text-amber-200 sm:text-base" : "text-slate-300"}`}>{value}</td>)}</tr>)}</tbody></table>
  </>;
}
