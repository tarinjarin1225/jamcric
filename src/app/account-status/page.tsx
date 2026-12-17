import Link from "next/link";
import { redirect } from "next/navigation";
import { createClient } from "@/lib/supabase/server";

export const dynamic = "force-dynamic";

export default async function AccountStatusPage() {
  if (!process.env.NEXT_PUBLIC_SUPABASE_URL || !process.env.NEXT_PUBLIC_SUPABASE_ANON_KEY) redirect("/login");
  const supabase = await createClient();
  const { data: { user } } = await supabase.auth.getUser();
  if (!user) redirect("/login");
  const { data: profile } = await supabase.from("profiles").select("is_active, subscription_expires_at").eq("id", user.id).maybeSingle();
  if (profile?.is_active !== false && !(profile?.subscription_expires_at && new Date(profile.subscription_expires_at).getTime() < Date.now())) redirect("/");
  const expired = Boolean(profile?.is_active !== false && profile?.subscription_expires_at && new Date(profile.subscription_expires_at).getTime() < Date.now());

  return <section className="mx-auto flex min-h-[60vh] max-w-xl items-center justify-center">
    <div className="w-full rounded-2xl border border-amber-300/20 bg-[#111a2b] p-6 text-center sm:p-10">
      <div className="mx-auto flex h-14 w-14 items-center justify-center rounded-2xl bg-amber-300/10 text-2xl text-amber-200">!</div>
      <p className="mt-5 text-xs font-bold uppercase tracking-[0.18em] text-amber-200">Account access paused</p>
      <h1 className="mt-2 text-2xl font-black text-white">{expired ? "Subscription Expired" : "Account Suspended"}</h1>
      <p className="mt-3 text-sm leading-6 text-slate-400">Scoring and match management are unavailable for this account. Contact an administrator to restore access.</p>
      <Link href="/" className="mt-6 inline-flex min-h-11 items-center rounded-lg bg-amber-300 px-5 text-sm font-bold text-[#201604] hover:bg-amber-200">Back to JamCric</Link>
    </div>
  </section>;
}
