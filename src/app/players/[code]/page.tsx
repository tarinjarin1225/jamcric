import Link from "next/link";
import { notFound } from "next/navigation";
import PlayerAvatar from "@/components/common/PlayerAvatar";
import { createPublicClient } from "@/lib/supabase/public";
import { careerStats, formatOvers, type PublicBall, type PublicInnings, type PublicMatch, type PublicTeam } from "@/lib/publicCricketStats";

export const generateMetadata = async ({ params }: { params: { code: string } }) => ({ title: `${params.code.toUpperCase()} Career Profile | JamCric`, description: "Player career stats and match history." });

type SquadLink = { match_id: string; team_id: string };
export default async function PlayerCareerPage({ params }: { params: { code: string } }) {
  if (!process.env.NEXT_PUBLIC_SUPABASE_URL || !process.env.NEXT_PUBLIC_SUPABASE_ANON_KEY) notFound();
  const db = createPublicClient();
  const code = decodeURIComponent(params.code).trim().toUpperCase();
  const { data: playerData } = await db.from("players").select("id, full_name, player_code, avatar_url, playing_role, batting_style, bowling_style").ilike("player_code", code).maybeSingle();
  if (!playerData) notFound();
  const player = playerData;
  const [teamLinksRes, squadRes, ballsRes] = await Promise.all([
    db.from("team_players").select("team_id").eq("player_id", player.id),
    db.from("match_squads").select("match_id, team_id").eq("player_id", player.id),
    db.from("ball_events").select("id, match_id, innings_id, ball_sequence, striker_id, bowler_id, runs_off_bat, extra_runs, extra_type, is_legal_delivery, is_wicket, dismissal_type, dismissed_player_id, is_deleted").or(`striker_id.eq.${player.id},bowler_id.eq.${player.id},dismissed_player_id.eq.${player.id}`).limit(50000),
  ]);
  const balls = (ballsRes.data ?? []) as PublicBall[];
  const squadLinks = (squadRes.data ?? []) as SquadLink[];
  const matchIds = Array.from(new Set([...squadLinks.map((item) => item.match_id), ...balls.map((item) => item.match_id)]));
  const teamIds = Array.from(new Set((teamLinksRes.data ?? []).map((item) => item.team_id).concat(squadLinks.map((item) => item.team_id))));
  const [teamsRes, matchesRes, inningsRes] = await Promise.all([
    teamIds.length ? db.from("teams").select("id, name, short_name").in("id", teamIds) : Promise.resolve({ data: [] }),
    matchIds.length ? db.from("matches").select("id, team_a_id, team_b_id, winner_team_id, status, result_summary, cricket_format, total_overs, match_date, venue").in("id", matchIds).order("match_date", { ascending: false }) : Promise.resolve({ data: [] }),
    matchIds.length ? db.from("innings").select("id, match_id, innings_number, total_runs, wickets, legal_balls, is_completed").in("match_id", matchIds) : Promise.resolve({ data: [] }),
  ]);
  const teams = (teamsRes.data ?? []) as PublicTeam[];
  const matches = (matchesRes.data ?? []) as PublicMatch[];
  const innings = (inningsRes.data ?? []) as PublicInnings[];
  const stats = careerStats(player.id, balls, innings, matchIds);
  const appearances = matches.map((match) => {
    const matchBalls = balls.filter((ball) => ball.match_id === match.id && !ball.is_deleted);
    const bat = matchBalls.filter((ball) => ball.striker_id === player.id && ball.extra_type !== "wide");
    const bowl = matchBalls.filter((ball) => ball.bowler_id === player.id);
    const wickets = bowl.filter((ball) => ball.is_wicket && !["run_out", "retired_hurt", "retired_out"].includes(ball.dismissal_type ?? "")).length;
    const legal = bowl.filter((ball) => ball.is_legal_delivery).length;
    const conceded = bowl.reduce((sum, ball) => sum + ball.runs_off_bat + (["wide", "no_ball"].includes(ball.extra_type ?? "") ? ball.extra_runs : 0), 0);
    const home = teams.find((team) => team.id === match.team_a_id)?.short_name || teams.find((team) => team.id === match.team_a_id)?.name || "Team A";
    const away = teams.find((team) => team.id === match.team_b_id)?.short_name || teams.find((team) => team.id === match.team_b_id)?.name || "Team B";
    return { match, runs: bat.reduce((sum, ball) => sum + ball.runs_off_bat, 0), faced: bat.length, fours: bat.filter((ball) => ball.runs_off_bat === 4).length, sixes: bat.filter((ball) => ball.runs_off_bat === 6).length, wickets, conceded, overs: formatOvers(legal), economy: legal ? (conceded * 6 / legal).toFixed(2) : "—", teams: `${home} vs ${away}` };
  });
  const formats = new Map<string, { matches: number; runs: number; wickets: number }>();
  for (const item of appearances) { const key = item.match.cricket_format || (item.match.total_overs ? `${item.match.total_overs} overs` : "Other"); const current = formats.get(key) ?? { matches: 0, runs: 0, wickets: 0 }; current.matches++; current.runs += item.runs; current.wickets += item.wickets; formats.set(key, current); }
  const associatedTeams = teams.filter((team) => (teamLinksRes.data ?? []).some((link) => link.team_id === team.id));
  const cardStats = [["Matches", String(stats.matches)], ["Total runs", String(stats.runs)], ["Batting average", stats.average.toFixed(2)], ["Strike rate", stats.strikeRate.toFixed(2)], ["High score", String(stats.highScore)], ["Wickets", String(stats.wickets)], ["Economy", stats.economy.toFixed(2)], ["Best bowling", stats.bestBowling], ["Fours", String(stats.fours)], ["Sixes", String(stats.sixes)]];
  return <main className="space-y-6 pb-8">
    <header className="overflow-hidden rounded-2xl border border-amber-300/20 bg-gradient-to-br from-[#142653] via-[#101c3b] to-[#0a132a] p-6 shadow-xl shadow-black/20 sm:p-9"><p className="text-xs font-black uppercase tracking-[0.22em] text-amber-300">JamCric · Career Profile</p><div className="mt-4 flex flex-col gap-5 sm:flex-row sm:items-center"><PlayerAvatar src={player.avatar_url} name={player.full_name} className="h-20 w-20 rounded-2xl border border-amber-200/20"/><div><h1 className="text-3xl font-black text-white sm:text-4xl">{player.full_name}</h1><span className="mt-2 inline-flex rounded-full border border-amber-300/30 bg-amber-300/10 px-3 py-1 text-sm font-black tracking-wide text-amber-200">{player.player_code}</span><p className="mt-3 text-sm text-slate-300">{associatedTeams.length ? associatedTeams.map((team) => <Link key={team.id} href={`/teams/${team.id}`} className="mr-2 inline-flex rounded-full border border-white/10 px-3 py-1 hover:border-amber-300/40">{team.name}</Link>) : "No associated teams yet"}</p><p className="mt-2 text-xs text-slate-400">{[player.playing_role, player.batting_style, player.bowling_style].filter(Boolean).join(" · ")}</p></div></div></header>
    <section><div className="mb-3"><h2 className="text-lg font-black text-white">Career Summary</h2><p className="text-xs text-slate-400">Calculated from recorded ball-by-ball scorecards</p></div><div className="grid grid-cols-2 gap-3 sm:grid-cols-3 lg:grid-cols-5">{cardStats.map(([label, value]) => <article key={label} className="rounded-xl border border-amber-300/15 bg-[#101c3b] p-4"><p className="text-[10px] font-bold uppercase tracking-wider text-slate-400">{label}</p><p className="mt-2 text-2xl font-black text-amber-100">{value}</p></article>)}</div></section>
    <section className="rounded-2xl border border-amber-300/15 bg-[#101c3b] p-5"><h2 className="font-black text-white">Format Breakdown</h2><div className="mt-3 grid gap-2 sm:grid-cols-2 lg:grid-cols-3">{Array.from(formats.entries()).map(([format, value]) => <div key={format} className="flex items-center justify-between rounded-lg border border-white/[0.07] bg-white/[0.02] px-4 py-3 text-sm"><b className="text-amber-100">{format}</b><span className="text-slate-400">{value.matches} matches · {value.runs} runs · {value.wickets} wickets</span></div>)}{formats.size === 0 && <p className="text-sm text-slate-500">Format stats appear after this player records match data.</p>}</div></section>
    <section className="overflow-hidden rounded-2xl border border-amber-300/15 bg-[#101c3b]"><div className="border-b border-white/10 p-5"><h2 className="font-black text-white">Match-by-Match History</h2><p className="mt-1 text-xs text-slate-400">Most recent appearances first</p></div><div className="overflow-x-auto"><table className="w-full min-w-[760px] text-left text-xs"><thead className="bg-[#08122a] uppercase text-amber-200"><tr>{["Match", "Date", "Batting", "Bowling", "Result"].map((label) => <th key={label} className="px-4 py-3">{label}</th>)}</tr></thead><tbody>{appearances.map(({ match, teams: matchTeams, runs, faced, fours, sixes, wickets, conceded, overs, economy }) => <tr key={match.id} className="border-t border-white/[0.06] text-slate-300"><td className="px-4 py-3"><Link href={`/matches/${match.id}/setup`} className="font-bold text-white hover:text-amber-200">{matchTeams}</Link><span className="block text-[10px] text-slate-500">{match.cricket_format || "Cricket"}{match.venue ? ` · ${match.venue}` : ""}</span></td><td className="px-4 py-3">{match.match_date ? new Date(match.match_date).toLocaleDateString("en", { year: "numeric", month: "short", day: "numeric" }) : "—"}</td><td className="px-4 py-3">{runs} ({faced}) · {fours}×4 · {sixes}×6</td><td className="px-4 py-3">{wickets}/{conceded} · {overs} ov · Econ {economy}</td><td className="px-4 py-3">{match.result_summary || match.status}</td></tr>)}{appearances.length === 0 && <tr><td colSpan={5} className="p-8 text-center text-slate-500">No match history recorded yet.</td></tr>}</tbody></table></div></section>
    <Link href="/rankings" className="inline-flex text-sm font-bold text-amber-200 hover:text-amber-100">← Back to Rankings</Link>
  </main>;
}
