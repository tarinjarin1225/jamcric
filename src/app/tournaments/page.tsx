import Link from "next/link";
import { redirect } from "next/navigation";
import { createClient } from "@/lib/supabase/server";

interface TournamentRecord {
  id: string;
  name?: string | null;
  title?: string | null;
  description?: string | null;
  status?: string | null;
}

export default async function TournamentsPage() {
  const supabase = await createClient();
  const { data: { user } } = await supabase.auth.getUser();
  if (!user) redirect("/login");

  const { data, error } = await supabase
    .from("tournaments")
    .select("*")
    .eq("created_by", user.id);
  const tournaments = (data ?? []) as TournamentRecord[];

  return (
    <section className="space-y-6">
      <div>
        <p className="text-xs font-bold uppercase tracking-[0.18em] text-[#10B981]">Your competitions</p>
        <h1 className="mt-2 text-3xl font-black tracking-tight text-white sm:text-4xl">Tournaments</h1>
        <p className="mt-2 max-w-xl text-sm leading-6 text-slate-400">Tournaments created by your account.</p>
      </div>
      {error ? (
        <div role="alert" className="rounded-xl border border-amber-400/20 bg-amber-400/[0.06] p-4 text-sm text-amber-100">Could not load tournaments: {error.message}</div>
      ) : tournaments.length ? (
        <div className="grid gap-4 sm:grid-cols-2 xl:grid-cols-3">
          {tournaments.map((tournament) => (
            <article key={tournament.id} className="rounded-2xl border border-white/10 bg-[#111a2b] p-5">
              <h2 className="text-lg font-bold text-white">{tournament.name || tournament.title || "Tournament"}</h2>
              {tournament.status && <p className="mt-2 text-xs font-bold uppercase tracking-wider text-emerald-300">{tournament.status}</p>}
              {tournament.description && <p className="mt-3 text-sm leading-6 text-slate-400">{tournament.description}</p>}
            </article>
          ))}
        </div>
      ) : (
        <div className="rounded-2xl border border-dashed border-white/15 bg-white/[0.02] px-5 py-12 text-center text-sm text-slate-400">No tournaments created by your account yet.</div>
      )}
      <Link href="/matches" className="inline-flex text-sm font-semibold text-emerald-300 hover:text-emerald-200">View your matches →</Link>
    </section>
  );
}
