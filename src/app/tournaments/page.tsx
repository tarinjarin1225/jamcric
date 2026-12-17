import Link from "next/link";
import Image from "next/image";
import { redirect } from "next/navigation";
import CreateTournamentForm from "@/components/tournaments/CreateTournamentForm";
import TournamentDeleteMenu from "@/components/tournaments/TournamentDeleteMenu";
import { createClient } from "@/lib/supabase/server";

export default async function TournamentsPage() {
  if (!process.env.NEXT_PUBLIC_SUPABASE_URL || !process.env.NEXT_PUBLIC_SUPABASE_ANON_KEY) redirect("/login");
  const supabase = await createClient();
  const { data: { user } } = await supabase.auth.getUser();
  if (!user) redirect("/login");
  const { data, error } = await supabase.from("tournaments")
    .select("id, name, logo_url, overs_per_innings, created_at, tournament_teams(team_id)")
    .eq("owner_id", user.id).order("created_at", { ascending: false });
  const tournamentIds = (data ?? []).map((tournament) => tournament.id);
  const { data: matchData } = tournamentIds.length
    ? await supabase.from("matches").select("id, tournament_id, status").in("tournament_id", tournamentIds)
    : { data: [] };
  const matchesByTournament = new Map<string, Array<{ id: string; status: string }>>();
  for (const match of matchData ?? []) {
    if (!match.tournament_id) continue;
    const current = matchesByTournament.get(match.tournament_id) ?? [];
    current.push({ id: match.id, status: match.status });
    matchesByTournament.set(match.tournament_id, current);
  }

  return <section className="mx-auto max-w-6xl space-y-7">
    <header className="relative overflow-hidden rounded-3xl border border-amber-200/15 bg-[radial-gradient(ellipse_at_top_right,_rgba(245,158,11,0.18),_transparent_45%),linear-gradient(135deg,#111a35,#080d20)] p-6 sm:p-9">
      <div className="relative z-10"><p className="text-xs font-black uppercase tracking-[0.24em] text-amber-300">Championship · Royal · Saffron</p><h1 className="mt-2 text-4xl font-black tracking-tight text-white sm:text-5xl">Tournament Hub</h1><p className="mt-3 max-w-xl text-sm leading-6 text-slate-300">Run your competition, manage squads, and send one unified graphic feed to PRISM or OBS.</p></div>
      <div aria-hidden="true" className="absolute -right-10 -top-16 h-72 w-72 rounded-full border border-amber-300/10"><div className="absolute inset-8 rounded-full border border-amber-300/10" /></div>
    </header>

    <CreateTournamentForm />
    {error && <p role="alert" className="rounded-xl border border-rose-300/20 bg-rose-300/10 p-4 text-sm text-rose-200">Could not load tournaments: {error.message}</p>}
    {data?.length ? <div className="grid gap-4 sm:grid-cols-2 xl:grid-cols-3">
      {data.map((item) => {
        const matches = matchesByTournament.get(item.id) ?? [];
        const teams = Array.isArray(item.tournament_teams) ? item.tournament_teams : [];
        return <article key={item.id} className="group rounded-2xl border border-amber-100/10 bg-[#111a35] p-5 transition hover:-translate-y-0.5 hover:border-amber-300/40">
          <div className="flex items-start justify-between gap-3"><Link href={`/tournaments/${item.id}`} className="flex min-w-0 items-center gap-3"><span className="shrink-0">{item.logo_url ? <Image src={item.logo_url} alt="" width={48} height={48} unoptimized className="h-12 w-12 rounded-xl object-cover" /> : <span className="grid h-12 w-12 place-items-center rounded-xl border border-amber-300/20 bg-amber-300/10 text-xl text-amber-200">♛</span>}</span><span className="min-w-0"><span className="block truncate text-lg font-black text-white group-hover:text-amber-100">{item.name}</span><span className="block text-xs text-slate-400">{item.overs_per_innings} overs per innings</span></span></Link><TournamentDeleteMenu tournamentId={item.id} /></div>
          <Link href={`/tournaments/${item.id}`} className="mt-5 flex gap-5 border-t border-white/[0.07] pt-4 text-xs"><span className="text-slate-400"><b className="text-amber-200">{teams.length}</b> teams</span><span className="text-slate-400"><b className="text-amber-200">{matches.length}</b> matches</span><span className="text-slate-400"><b className="text-emerald-300">{matches.filter((match) => match.status === "live" || match.status === "innings_break").length}</b> live</span></Link>
        </article>;
      })}
    </div> : !error && <div className="rounded-2xl border border-dashed border-amber-200/20 bg-[#111a35]/60 p-10 text-center text-sm text-slate-400">Your championship slate is ready. Create a tournament to get started.</div>}
  </section>;
}
