import Link from "next/link";
import { redirect } from "next/navigation";
import MatchList, { type MatchListItem } from "@/components/matches/MatchList";
import { createClient } from "@/lib/supabase/server";

export default async function MatchesPage() {
  if (!process.env.NEXT_PUBLIC_SUPABASE_URL || !process.env.NEXT_PUBLIC_SUPABASE_ANON_KEY) {
    return (
      <section className="rounded-2xl border border-amber-400/20 bg-[#111a2b] p-6 text-sm leading-6 text-amber-100">
        Add your Supabase project URL and anon key to <code>.env.local</code> to load matches.
      </section>
    );
  }

  const supabase = await createClient();
  const { data: { user } } = await supabase.auth.getUser();
  if (!user) redirect("/login");
  const { data, error } = await supabase
    .from("matches")
    .select("id, created_by, team_a:teams!team_a_id(id, name, short_name, logo_url), team_b:teams!team_b_id(id, name, short_name, logo_url), venue, match_date, cricket_format, total_overs, status, result_summary")
    .eq("created_by", user.id)
    .order("match_date", { ascending: false });

  const matches = (data ?? []) as unknown as MatchListItem[];

  return (
    <section className="space-y-6">
      <div className="flex flex-col justify-between gap-4 sm:flex-row sm:items-end">
        <div>
          <p className="text-xs font-bold uppercase tracking-[0.18em] text-[#10B981]">Every game, one place</p>
          <h1 className="mt-2 text-3xl font-black tracking-tight text-white sm:text-4xl">Matches</h1>
          <p className="mt-2 max-w-xl text-sm leading-6 text-slate-400">Follow live action, manage upcoming fixtures, and revisit completed games.</p>
        </div>
        <Link href="/matches/new" className="inline-flex min-h-11 items-center justify-center gap-2 self-start rounded-lg bg-[#10B981] px-4 text-sm font-bold text-[#052016] transition hover:bg-emerald-400 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-emerald-300 sm:self-auto">
          <svg aria-hidden="true" viewBox="0 0 20 20" fill="none" className="h-4 w-4"><path d="M10 4v12M4 10h12" stroke="currentColor" strokeWidth="2" strokeLinecap="round" /></svg>
          Create Match
        </Link>
      </div>

      {error ? (
        <div role="alert" className="rounded-xl border border-rose-400/20 bg-rose-400/10 p-4 text-sm leading-6 text-rose-200">Could not load matches: {error.message}</div>
      ) : (
        <MatchList matches={matches} ownerId={user.id} />
      )}
    </section>
  );
}
