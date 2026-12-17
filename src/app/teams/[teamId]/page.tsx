import Link from "next/link";
import { notFound } from "next/navigation";
import TeamRosterManager, { type TeamRosterPlayer } from "@/components/teams/TeamRosterManager";
import TeamEditForm from "@/components/teams/TeamEditForm";
import { createClient } from "@/lib/supabase/server";

interface TeamDetails {
  id: string;
  name: string;
  short_name: string | null;
  logo_url: string | null;
  description: string | null;
  owner_id: string;
  created_by: string | null;
}

interface JoinedPlayer {
  team_id: string;
  player_id: string;
  is_captain: boolean;
  added_by: string | null;
  players: Omit<TeamRosterPlayer, "is_captain" | "added_by"> | null;
}

export default async function TeamDetailsPage({
  params,
}: {
  params: { teamId: string };
}) {
  if (!process.env.NEXT_PUBLIC_SUPABASE_URL || !process.env.NEXT_PUBLIC_SUPABASE_ANON_KEY) {
    return (
      <section className="rounded-2xl border border-amber-400/20 bg-[#111a2b] p-6 text-sm leading-6 text-amber-100">
        Add your Supabase project URL and anon key to <code>.env.local</code> to load team details.
      </section>
    );
  }

  const supabase = await createClient();
  const { data: { user } } = await supabase.auth.getUser();
  const [{ data: teamData, error: teamError }, { data: rosterData }] = await Promise.all([
    supabase.from("teams").select("*").eq("id", params.teamId).maybeSingle(),
    supabase
      .from("team_players")
      .select("team_id, player_id, is_captain, added_by, players(id, full_name, player_code, created_by, jersey_number, avatar_url, batting_style, bowling_style, playing_role)")
      .eq("team_id", params.teamId),
  ]);

  if (teamError || !teamData) notFound();

  const team = teamData as TeamDetails;
  const rosterLinks = (rosterData ?? []) as unknown as JoinedPlayer[];
  const roster: TeamRosterPlayer[] = rosterLinks
    .map((link) => {
      const player = link.players;
      if (!player) return null;
      return {
        ...player,
        is_captain: link.is_captain,
        added_by: link.added_by,
      };
    })
    .filter((player): player is TeamRosterPlayer => player !== null)
    .sort((a, b) => (a.jersey_number ?? Number.MAX_SAFE_INTEGER) - (b.jersey_number ?? Number.MAX_SAFE_INTEGER));
  const captain = roster.find((player) => player.is_captain);
  const isCreator = user?.id === team.created_by;

  return (
    <div className="space-y-8">
      <Link href="/teams" className="inline-flex text-sm font-semibold text-slate-400 transition hover:text-emerald-300">← All teams</Link>

      <section className="rounded-2xl border border-white/10 bg-gradient-to-br from-[#131f32] to-[#111a2b] p-5 sm:p-8">
        <div className="flex flex-col gap-5 sm:flex-row sm:items-center">
          {team.logo_url ? (
            // eslint-disable-next-line @next/next/no-img-element
            <img src={team.logo_url} alt={`${team.name} logo`} className="h-20 w-20 rounded-2xl border border-white/10 bg-[#0B1120] object-cover" />
          ) : (
            <div className="flex h-20 w-20 shrink-0 items-center justify-center rounded-2xl border border-emerald-400/20 bg-emerald-400/10 text-lg font-black tracking-wide text-emerald-300">
              {(team.short_name || team.name.slice(0, 3)).slice(0, 5).toUpperCase()}
            </div>
          )}
          <div className="min-w-0 flex-1">
            <p className="text-xs font-bold uppercase tracking-[0.18em] text-[#10B981]">Team profile</p>
            <h1 className="mt-1 text-3xl font-black tracking-tight text-white sm:text-4xl">{team.name}</h1>
            <p className="mt-1 text-sm font-bold tracking-[0.12em] text-slate-400">{team.short_name || "TEAM"}</p>
            {team.description && <p className="mt-4 max-w-3xl text-sm leading-6 text-slate-300">{team.description}</p>}
            {isCreator && <TeamEditForm teamId={team.id} name={team.name} shortName={team.short_name ?? ""} description={team.description ?? ""} logoUrl={team.logo_url} />}
            {!isCreator && <p className="mt-3 text-xs text-slate-500">🔒 Managed by the team creator</p>}
          </div>
          <div className="self-start rounded-xl border border-amber-400/20 bg-amber-400/[0.07] px-3 py-2 sm:self-center">
            <p className="text-[10px] font-bold uppercase tracking-[0.14em] text-amber-300">Captain</p>
            <p className="mt-1 text-sm font-semibold text-amber-100">{captain ? <Link href={`/players/${encodeURIComponent(captain.player_code)}`} className="hover:text-amber-200 hover:underline">{captain.full_name} <span className="text-[10px] text-amber-200/70">{captain.player_code}</span></Link> : "Not assigned"}</p>
          </div>
        </div>
      </section>

      <TeamRosterManager teamId={team.id} currentUserId={user?.id ?? null} players={roster} />
    </div>
  );
}
