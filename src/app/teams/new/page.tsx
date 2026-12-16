import Link from "next/link";
import { redirect } from "next/navigation";
import TeamCreateForm from "@/components/teams/TeamCreateForm";
import { createClient } from "@/lib/supabase/server";

export default async function NewTeamPage() {
  if (!process.env.NEXT_PUBLIC_SUPABASE_URL || !process.env.NEXT_PUBLIC_SUPABASE_ANON_KEY) {
    return (
      <section className="mx-auto max-w-xl rounded-2xl border border-amber-400/20 bg-[#111a2b] p-6 sm:p-8">
        <h1 className="text-2xl font-bold text-white">Supabase setup needed</h1>
        <p className="mt-3 text-sm leading-6 text-slate-400">Add your Supabase project URL and anon key to <code className="text-amber-200">.env.local</code> to create a team.</p>
        <Link href="/teams" className="mt-5 inline-flex text-sm font-semibold text-emerald-300 hover:text-emerald-200">← Back to teams</Link>
      </section>
    );
  }

  const supabase = await createClient();
  const { data: { user } } = await supabase.auth.getUser();

  if (!user) {
    redirect("/login");
  }

  return <TeamCreateForm ownerId={user.id} />;
}
