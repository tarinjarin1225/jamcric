import { redirect } from "next/navigation";
import SignOutButton from "@/components/auth/SignOutButton";
import { createClient } from "@/lib/supabase/server";

export default async function ProfilePage() {
  if (!process.env.NEXT_PUBLIC_SUPABASE_URL || !process.env.NEXT_PUBLIC_SUPABASE_ANON_KEY) {
    redirect("/login");
  }

  const supabase = await createClient();
  const { data: { user } } = await supabase.auth.getUser();

  if (!user) {
    redirect("/login");
  }

  const { data: profile } = await supabase
    .from("profiles")
    .select("full_name, role")
    .eq("id", user.id)
    .maybeSingle();

  const fullName = profile?.full_name || user.user_metadata?.full_name || "JamCric player";
  const role = profile?.role || "Player";
  const initials = String(fullName)
    .split(/\s+/)
    .slice(0, 2)
    .map((part: string) => part[0]?.toUpperCase())
    .join("");

  return (
    <section className="mx-auto max-w-2xl">
      <p className="text-xs font-bold uppercase tracking-[0.18em] text-[#10B981]">Your account</p>
      <div className="mt-3 flex flex-col gap-6 rounded-2xl border border-white/10 bg-[#111a2b] p-5 sm:flex-row sm:items-center sm:p-8">
        <div aria-hidden="true" className="flex h-16 w-16 shrink-0 items-center justify-center rounded-2xl bg-emerald-400/10 text-xl font-black text-emerald-300">
          {initials}
        </div>
        <div className="min-w-0 flex-1">
          <h1 className="text-2xl font-bold text-white">{fullName}</h1>
          <p className="mt-1 break-all text-sm text-slate-400">{user.email}</p>
          <span className="mt-3 inline-flex rounded-full border border-emerald-400/20 bg-emerald-400/10 px-2.5 py-1 text-xs font-semibold capitalize text-emerald-300">
            {role}
          </span>
        </div>
        <SignOutButton />
      </div>
    </section>
  );
}
