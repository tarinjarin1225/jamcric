import Link from "next/link";
import { createClient } from "@/lib/supabase/server";

interface TeamRecord {
  id: string;
  name: string;
  short_name: string | null;
  description: string | null;
  logo_url: string | null;
  player_count?: number | null;
  players_count?: number | null;
  team_players?: { count: number }[] | null;
}

async function getTeams(): Promise<{ teams: TeamRecord[]; error: string | null }> {
  try {
    const supabase = await createClient();
    const withPlayerCount = await supabase
      .from("teams")
      .select("*, team_players(count)")
      .order("name", { ascending: true });

    if (!withPlayerCount.error) {
      return { teams: (withPlayerCount.data ?? []) as TeamRecord[], error: null };
    }

    const fallback = await supabase.from("teams").select("*").order("name", { ascending: true });
    if (fallback.error) {
      return { teams: [], error: fallback.error.message };
    }

    return { teams: (fallback.data ?? []) as TeamRecord[], error: null };
  } catch (error) {
    return {
      teams: [],
      error: error instanceof Error ? error.message : "Could not load teams.",
    };
  }
}

function playerCount(team: TeamRecord) {
  return team.team_players?.[0]?.count ?? team.player_count ?? team.players_count ?? 0;
}

export default async function TeamsPage() {
  const supabase = await createClient();
  const { data: { user } } = await supabase.auth.getUser();
  const { teams, error } = await getTeams();

  return (
    <section className="space-y-6">
      <div className="flex flex-col justify-between gap-4 sm:flex-row sm:items-end">
        <div>
          <p className="text-xs font-bold uppercase tracking-[0.18em] text-[#10B981]">Build your squad</p>
          <h1 className="mt-2 text-3xl font-black tracking-tight text-white sm:text-4xl">Teams</h1>
          <p className="mt-2 max-w-xl text-sm leading-6 text-slate-400">Create and manage the teams that take the field.</p>
        </div>
        {user ? <Link href="/teams/new" className="inline-flex min-h-11 items-center justify-center gap-2 self-start rounded-lg bg-[#10B981] px-4 text-sm font-bold text-[#052016] transition hover:bg-emerald-400 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-emerald-300 sm:self-auto">
          <svg aria-hidden="true" viewBox="0 0 20 20" fill="none" className="h-4 w-4"><path d="M10 4v12M4 10h12" stroke="currentColor" strokeWidth="2" strokeLinecap="round" /></svg>
          Create Team
        </Link> : <Link href="/login" className="inline-flex min-h-11 items-center justify-center self-start rounded-lg border border-white/15 px-4 text-sm font-semibold text-slate-200 sm:self-auto">Sign in to create a team</Link>}
      </div>

      {error ? (
        <div role="status" className="rounded-xl border border-amber-400/20 bg-amber-400/[0.06] p-4 text-sm leading-6 text-amber-100">
          Teams are unavailable right now. {error}
        </div>
      ) : teams.length === 0 ? (
        <div className="rounded-2xl border border-dashed border-white/15 bg-white/[0.02] px-5 py-12 text-center sm:py-16">
          <div className="mx-auto flex h-12 w-12 items-center justify-center rounded-2xl bg-emerald-400/10 text-[#10B981]">
            <svg aria-hidden="true" viewBox="0 0 24 24" fill="none" className="h-6 w-6"><path d="M16 20v-1.5a4.5 4.5 0 0 0-4.5-4.5h-3A4.5 4.5 0 0 0 4 18.5V20M10 10a3 3 0 1 0 0-6 3 3 0 0 0 0 6ZM16 4.2a3 3 0 0 1 0 5.8M20 20v-1.5a4.5 4.5 0 0 0-3.3-4.3" stroke="currentColor" strokeWidth="1.6" strokeLinecap="round" strokeLinejoin="round" /></svg>
          </div>
          <h2 className="mt-4 text-lg font-bold text-white">No teams yet</h2>
          <p className="mx-auto mt-2 max-w-sm text-sm leading-6 text-slate-400">Create your first team and get your squad ready for the next match.</p>
          {user ? <Link href="/teams/new" className="mt-5 inline-flex min-h-10 items-center justify-center rounded-lg border border-emerald-400/30 px-4 text-sm font-semibold text-emerald-300 transition hover:bg-emerald-400/10">Create a team</Link> : <Link href="/login" className="mt-5 inline-flex min-h-10 items-center justify-center rounded-lg border border-white/15 px-4 text-sm font-semibold text-slate-300">Sign in to create a team</Link>}
        </div>
      ) : (
        <div className="grid gap-4 sm:grid-cols-2 xl:grid-cols-3">
          {teams.map((team) => (
            <Link key={team.id} href={`/teams/${team.id}`} className="group rounded-2xl border border-white/10 bg-[#111a2b] p-5 transition hover:-translate-y-0.5 hover:border-emerald-400/30 hover:bg-[#131f32]">
              <div className="flex items-center gap-4">
                {team.logo_url ? (
                  // eslint-disable-next-line @next/next/no-img-element
                  <img src={team.logo_url} alt={`${team.name} logo`} className="h-14 w-14 rounded-xl border border-white/10 bg-[#0B1120] object-cover" />
                ) : (
                  <span aria-label={`${team.short_name || team.name} team badge`} className="flex h-14 w-14 shrink-0 items-center justify-center rounded-xl border border-emerald-400/20 bg-emerald-400/10 text-sm font-black tracking-wide text-emerald-300">
                    {(team.short_name || team.name.slice(0, 3)).slice(0, 5).toUpperCase()}
                  </span>
                )}
                <div className="min-w-0 flex-1">
                  <h2 className="truncate text-lg font-bold text-white group-hover:text-emerald-100">{team.name}</h2>
                  <p className="mt-1 text-xs font-bold tracking-[0.12em] text-emerald-300">{team.short_name || "TEAM"}</p>
                </div>
                <svg aria-hidden="true" viewBox="0 0 20 20" fill="none" className="h-4 w-4 shrink-0 text-slate-500 transition group-hover:translate-x-1 group-hover:text-[#10B981]"><path d="M4 10h12m-5-5 5 5-5 5" stroke="currentColor" strokeWidth="1.6" strokeLinecap="round" strokeLinejoin="round" /></svg>
              </div>
              <p className="mt-5 min-h-10 text-sm leading-5 text-slate-400">{team.description || "No team description added yet."}</p>
              <div className="mt-4 flex items-center gap-2 border-t border-white/[0.07] pt-4 text-xs font-medium text-slate-400">
                <svg aria-hidden="true" viewBox="0 0 20 20" fill="none" className="h-4 w-4 text-slate-500"><circle cx="7" cy="6" r="3" stroke="currentColor" strokeWidth="1.4"/><path d="M1.8 17v-1.2A4.8 4.8 0 0 1 6.6 11h.8a4.8 4.8 0 0 1 4.8 4.8V17M13 4a3 3 0 0 1 0 5.8M14 11.2a4.8 4.8 0 0 1 4.2 4.8v1" stroke="currentColor" strokeWidth="1.4" strokeLinecap="round" /></svg>
                {playerCount(team)} {playerCount(team) === 1 ? "player" : "players"}
              </div>
            </Link>
          ))}
        </div>
      )}
    </section>
  );
}
