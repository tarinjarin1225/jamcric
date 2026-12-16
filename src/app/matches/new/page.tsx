import Link from "next/link";
import { redirect } from "next/navigation";
import MatchCreateForm, { type AvailableTeam } from "@/components/matches/MatchCreateForm";
import { createClient } from "@/lib/supabase/server";
import { overlayThemes, type OverlayThemeId } from "@/lib/overlayThemes";

export default async function NewMatchPage({ searchParams }: { searchParams: { theme?: string } }) {
  if (!process.env.NEXT_PUBLIC_SUPABASE_URL || !process.env.NEXT_PUBLIC_SUPABASE_ANON_KEY) {
    return (
      <section className="mx-auto max-w-2xl rounded-2xl border border-amber-400/20 bg-[#111a2b] p-6 text-sm leading-6 text-amber-100">
        Add your Supabase project URL and anon key to <code>.env.local</code> before creating matches.
      </section>
    );
  }

  const supabase = await createClient();
  const { data: { user } } = await supabase.auth.getUser();
  if (!user) redirect("/login");

  const { data, error } = await supabase
    .from("teams")
    .select("id, name, short_name")
    .eq("owner_id", user.id)
    .order("name", { ascending: true });
  const teams = (data ?? []) as AvailableTeam[];
  const initialTheme: OverlayThemeId = overlayThemes.find((theme) => theme.id === searchParams.theme)?.id ?? "broadcast_blue";

  return (
    <section className="mx-auto max-w-3xl">
      <Link href="/matches" className="text-sm font-semibold text-slate-400 transition hover:text-emerald-300">← All matches</Link>
      <div className="mt-3 rounded-2xl border border-white/10 bg-[#111a2b] p-4 sm:p-6">
        <p className="text-[10px] font-black uppercase tracking-[0.16em] text-[#10B981]">New fixture</p>
        <h1 className="mt-1 text-2xl font-black tracking-tight text-white">Create Match</h1>
        <p className="mt-1 text-xs leading-5 text-slate-400">Set up the teams and match basics. Toss and opener setup comes next.</p>
        {error ? (
          <div role="alert" className="mt-6 rounded-lg border border-rose-400/20 bg-rose-400/10 p-4 text-sm text-rose-200">Could not load teams: {error.message}</div>
        ) : (
          <MatchCreateForm teams={teams} userId={user.id} initialTheme={initialTheme} />
        )}
      </div>
    </section>
  );
}
