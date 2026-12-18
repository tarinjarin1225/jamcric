import { notFound } from "next/navigation";
import LiveMatchCentre, { type LiveEvent, type LiveInnings, type LiveMatch, type LivePlayer, type LiveTeam } from "@/components/matches/LiveMatchCentre";
import { createClient } from "@/lib/supabase/server";

export default async function LiveMatchPage({ params }: { params: { matchId: string } }) {
  if (!process.env.NEXT_PUBLIC_SUPABASE_URL || !process.env.NEXT_PUBLIC_SUPABASE_ANON_KEY) {
    return <section className="mx-auto max-w-3xl rounded-2xl border border-white/10 bg-[#111a2b] p-6 text-center"><h1 className="text-xl font-bold">Match Centre</h1><p className="mt-2 text-sm text-slate-400">Connect Supabase to view match details.</p></section>;
  }
  const supabase = await createClient();
  const { data: matchData } = await supabase.from("matches")
    .select("id, created_by, team_a_id, team_b_id, venue, match_date, cricket_format, total_overs, balls_per_over, status, result_summary, team_a:teams!team_a_id(id, name, short_name, logo_url), team_b:teams!team_b_id(id, name, short_name, logo_url)")
    .eq("id", params.matchId).maybeSingle();
  if (!matchData) notFound();
  const [{ data: inningsData }, { data: rosterData }] = await Promise.all([
    supabase.from("innings").select("*").eq("match_id", params.matchId).order("innings_number", { ascending: true }),
    supabase.from("team_players").select("team_id, players(id, full_name, player_code, jersey_number, playing_role)").in("team_id", [matchData.team_a_id, matchData.team_b_id]),
  ]);
  const innings = inningsData ?? [];
  const { data: eventData } = innings.length
    ? await supabase.from("ball_events").select("*").in("innings_id", innings.map((row) => row.id)).order("ball_sequence", { ascending: true })
    : { data: [] };
  const normalized = matchData as unknown as LiveMatch & { team_a: LiveTeam | LiveTeam[] | null; team_b: LiveTeam | LiveTeam[] | null };
  const match: LiveMatch = {
    ...normalized,
    team_a: Array.isArray(normalized.team_a) ? normalized.team_a[0] ?? null : normalized.team_a,
    team_b: Array.isArray(normalized.team_b) ? normalized.team_b[0] ?? null : normalized.team_b,
  };
  const links = (rosterData ?? []) as unknown as { team_id: string; players: Omit<LivePlayer, "team_id"> | Omit<LivePlayer, "team_id">[] | null }[];
  const players: LivePlayer[] = links.flatMap((link) => {
    const player = Array.isArray(link.players) ? link.players[0] : link.players;
    return player ? [{ ...player, team_id: link.team_id }] : [];
  });
  return <LiveMatchCentre match={match} innings={(innings ?? []) as unknown as LiveInnings[]} events={(eventData ?? []) as unknown as LiveEvent[]} players={players} />;
}
