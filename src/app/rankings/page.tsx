import RankingsDirectory from "@/components/rankings/RankingsDirectory";
import { createPublicClient } from "@/lib/supabase/public";
import { careerStats, type PublicBall, type PublicInnings, type PublicMatch, type PublicPlayer, type PublicTeam } from "@/lib/publicCricketStats";

export const metadata = { title: "Global Rankings | JamCric", description: "Public cricket player and team rankings." };
export const dynamic = "force-dynamic";

export default async function RankingsPage() {
  if (!process.env.NEXT_PUBLIC_SUPABASE_URL || !process.env.NEXT_PUBLIC_SUPABASE_ANON_KEY) return <Notice message="Configure Supabase to view the global rankings." />;
  const db = createPublicClient();
  const [playersRes, teamsRes, linksRes, squadsRes, matchesRes, inningsRes, ballsRes] = await Promise.all([
    db.from("players").select("id, full_name, player_code, avatar_url").order("full_name").limit(5000),
    db.from("teams").select("id, name, short_name").order("name").limit(2000),
    db.from("team_players").select("team_id, player_id").limit(10000),
    db.from("match_squads").select("match_id, player_id").limit(50000),
    db.from("matches").select("id, team_a_id, team_b_id, winner_team_id, status, result_summary, cricket_format, total_overs, match_date, venue").limit(10000),
    db.from("innings").select("id, match_id, innings_number, total_runs, wickets, legal_balls, is_completed").limit(20000),
    db.from("ball_events").select("id, match_id, innings_id, ball_sequence, striker_id, bowler_id, runs_off_bat, extra_runs, extra_type, is_legal_delivery, is_wicket, dismissal_type, dismissed_player_id, is_deleted").limit(50000),
  ]);
  const players = (playersRes.data ?? []) as PublicPlayer[];
  const teams = (teamsRes.data ?? []) as PublicTeam[];
  const matches = (matchesRes.data ?? []) as PublicMatch[];
  const innings = (inningsRes.data ?? []) as PublicInnings[];
  const balls = (ballsRes.data ?? []) as PublicBall[];
  const links = linksRes.data ?? [];
  const playerTeams: Record<string, string[]> = {};
  for (const link of links) (playerTeams[link.player_id] ??= []).push(link.team_id);
  const stats = Object.fromEntries(players.map((player) => {
    const appearances = (squadsRes.data ?? []).filter((row) => row.player_id === player.id).map((row) => row.match_id);
    const ballMatches = balls.filter((ball) => ball.striker_id === player.id || ball.bowler_id === player.id).map((ball) => ball.match_id);
    return [player.id, careerStats(player.id, balls, innings, [...appearances, ...ballMatches])];
  }));
  const teamStats = teams.map((team) => {
    const played = matches.filter((match) => (match.team_a_id === team.id || match.team_b_id === team.id) && ["completed", "live"].includes(match.status));
    const won = played.filter((match) => match.winner_team_id === team.id).length;
    const tied = played.filter((match) => match.status === "completed" && !match.winner_team_id).length;
    return { ...team, played: played.length, won, lost: played.filter((match) => match.winner_team_id && match.winner_team_id !== team.id).length, tied, winRate: played.length ? won * 100 / played.length : 0 };
  }).sort((a, b) => b.won - a.won || b.winRate - a.winRate);
  return <RankingsDirectory players={players} teams={teams} playerTeams={playerTeams} stats={stats} teamStats={teamStats} />;
}
function Notice({ message }: { message: string }) { return <main className="rounded-2xl border border-amber-300/20 bg-[#111a2b] p-8 text-amber-100">{message}</main>; }
