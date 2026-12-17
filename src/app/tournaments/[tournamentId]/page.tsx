import Link from "next/link";
import Image from "next/image";
import { notFound, redirect } from "next/navigation";
import MatchCreateForm, { type AvailableTeam } from "@/components/matches/MatchCreateForm";
import TournamentBroadcastController from "@/components/tournaments/TournamentBroadcastController";
import TournamentManager, { type TournamentRoster } from "@/components/tournaments/TournamentManager";
import TournamentStats from "@/components/tournaments/TournamentStats";
import TournamentDeleteMenu from "@/components/tournaments/TournamentDeleteMenu";
import { calculateTournamentStats, type TournamentBall, type TournamentInnings, type TournamentMatch, type TournamentPlayer, type TournamentTeam } from "@/lib/tournamentStats";
import { createClient } from "@/lib/supabase/server";

type TeamRow = { id: string; name: string; short_name: string | null; logo_url?: string | null };
type Relation<T> = T | T[] | null;
function one<T>(value: Relation<T>): T | null { return Array.isArray(value) ? value[0] ?? null : value as T | null; }

export const dynamic = "force-dynamic";

export default async function TournamentDetailPage({ params }: { params: { tournamentId: string } }) {
  if (!process.env.NEXT_PUBLIC_SUPABASE_URL || !process.env.NEXT_PUBLIC_SUPABASE_ANON_KEY) redirect("/login");
  const supabase = await createClient();
  const { data: { user } } = await supabase.auth.getUser();
  if (!user) redirect("/login");
  const { data: tournament } = await supabase.from("tournaments").select("*").eq("id", params.tournamentId).eq("owner_id", user.id).maybeSingle();
  if (!tournament) notFound();

  const [{ data: allTeamData }, { data: linkData }, { data: matchData }] = await Promise.all([
    supabase.from("teams").select("id, name, short_name, logo_url").eq("owner_id", user.id).order("name"),
    supabase.from("tournament_teams").select("team_id").eq("tournament_id", tournament.id),
    supabase.from("matches").select("id, created_by, status, winner_team_id, result_summary, team_a_id, team_b_id, match_date, venue, total_overs, balls_per_over").eq("tournament_id", tournament.id).order("match_date", { ascending: false }),
  ]);
  const allTeams = (allTeamData ?? []) as TeamRow[];
  const linkedIds = (linkData ?? []).map((row) => row.team_id);
  const linkedTeams = allTeams.filter((team) => linkedIds.includes(team.id));
  let rosterData: unknown[] = [];
  if (linkedIds.length) {
    const result = await supabase.from("team_players").select("team_id, player_id, added_by, players(id, full_name, player_code, created_by)").in("team_id", linkedIds);
    rosterData = (result.data ?? []) as unknown[];
  }
  const rosterRows = rosterData as Array<{ team_id: string; player_id: string; added_by: string | null; players: Relation<{ id: string; full_name: string; player_code: string; created_by: string | null }> }>;
  const roster: TournamentRoster[] = linkedTeams.map((team) => ({
    team,
    players: rosterRows.filter((row) => row.team_id === team.id).flatMap((row) => { const player = one(row.players); return player ? [{ id: player.id, full_name: player.full_name, player_code: player.player_code, created_by: player.created_by, added_by: row.added_by }] : []; }),
  }));
  const rawMatches = (matchData ?? []) as Array<{ id: string; created_by: string | null; status: string; winner_team_id: string | null; result_summary: string | null; team_a_id: string; team_b_id: string; match_date: string | null; venue: string | null; total_overs: number; balls_per_over: number | null }>;
  const teamNames = new Map(allTeams.map((team) => [team.id, team.short_name || team.name]));
  const matches: TournamentMatch[] = rawMatches.map((match) => ({ ...match, createdBy: match.created_by, winnerTeamId: match.winner_team_id, resultSummary: match.result_summary, teamAId: match.team_a_id, teamBId: match.team_b_id, teamA: teamNames.get(match.team_a_id) ?? "Team A", teamB: teamNames.get(match.team_b_id) ?? "Team B", matchDate: match.match_date, totalOvers: match.total_overs, ballsPerOver: match.balls_per_over }));

  let innings: TournamentInnings[] = [];
  let balls: TournamentBall[] = [];
  if (rawMatches.length) {
    const inningsResult = await supabase.from("innings").select("id, match_id, innings_number, batting_team_id, bowling_team_id, total_runs, wickets, legal_balls").in("match_id", rawMatches.map((match) => match.id));
    innings = (inningsResult.data ?? []) as TournamentInnings[];
    if (innings.length) {
      const ballsResult = await supabase.from("ball_events").select("id, innings_id, striker_id, bowler_id, runs_off_bat, extra_runs, extra_type, is_legal_delivery, is_wicket, dismissal_type, dismissed_player_id, is_deleted").in("innings_id", innings.map((row) => row.id));
      balls = (ballsResult.data ?? []) as TournamentBall[];
    }
  }
  const tournamentTeams: TournamentTeam[] = linkedTeams.map((team) => ({ id: team.id, name: team.name, shortName: team.short_name }));
  const tournamentPlayers: TournamentPlayer[] = rosterRows.flatMap((row) => { const player = one(row.players); return player ? [{ id: player.id, name: player.full_name, teamId: row.team_id, playerCode: player.player_code }] : []; });
  const stats = calculateTournamentStats(tournamentTeams, matches, innings, balls, tournamentPlayers);
  const activeMatch = rawMatches.find((match) => match.id === tournament.active_match_id);
  const matchFormTeams: AvailableTeam[] = linkedTeams.map((team) => ({ id: team.id, name: team.name, short_name: team.short_name }));

  return <section className="mx-auto max-w-6xl space-y-5">
    <Link href="/tournaments" className="text-sm font-semibold text-slate-400 hover:text-amber-200">← Tournament Hub</Link>
    <header className="flex flex-wrap items-center gap-4 rounded-3xl border border-amber-200/15 bg-[radial-gradient(ellipse_at_top_right,_rgba(245,158,11,0.17),_transparent_48%),linear-gradient(135deg,#111a35,#080d20)] p-5 sm:p-7">
      {tournament.logo_url ? <Image src={tournament.logo_url} alt="" width={64} height={64} unoptimized className="h-16 w-16 rounded-2xl border border-amber-200/20 object-cover" /> : <span className="grid h-16 w-16 place-items-center rounded-2xl border border-amber-300/20 bg-amber-300/10 text-3xl text-amber-200">♛</span>}
      <div className="min-w-0 flex-1"><p className="text-[10px] font-black uppercase tracking-[0.2em] text-amber-300">Tournament · {tournament.overs_per_innings} overs</p><h1 className="mt-1 text-3xl font-black tracking-tight text-white sm:text-4xl">{tournament.name}</h1><p className="mt-1 text-sm text-slate-400">{linkedTeams.length} teams · {matches.length} matches</p></div>
      {activeMatch && <Link href={`/scorer/${activeMatch.id}`} className="rounded-lg bg-rose-400/10 px-4 py-2 text-xs font-black uppercase tracking-wider text-rose-200">● Live match</Link>}
      <TournamentDeleteMenu tournamentId={tournament.id} redirectToHub />
    </header>

    <TournamentBroadcastController tournamentId={tournament.id} activeMode={tournament.overlay_mode ?? "live_score"} />
    <TournamentManager tournamentId={tournament.id} ownerId={user.id} allTeams={allTeams} tournamentTeams={roster} />

    <section className="rounded-2xl border border-amber-100/10 bg-[#111a35] p-4 sm:p-5"><div className="mb-4"><p className="text-[10px] font-black uppercase tracking-[0.18em] text-amber-300">Tournament fixtures</p><h2 className="mt-1 text-xl font-black text-white">Create a match in this tournament</h2></div><MatchCreateForm teams={matchFormTeams} userId={user.id} tournamentId={tournament.id} defaultOvers={tournament.overs_per_innings ?? 10} initialTheme="royal_saffron" /></section>

    <TournamentStats name={tournament.name} createdAt={tournament.created_at} teamsCount={linkedTeams.length} ownerId={user.id} matches={matches} table={stats.pointTable} batting={stats.batting} bowling={stats.bowling} mostSixes={stats.mostSixes} mostFours={stats.mostFours} />
  </section>;
}
