import { redirect } from "next/navigation";
import AdminDashboard, { type AdminUser, type MonitoredMatch } from "@/components/admin/AdminDashboard";
import { createClient } from "@/lib/supabase/server";

export const dynamic = "force-dynamic";

function teamLabel(value: unknown, fallback: string) {
  const team = (Array.isArray(value) ? value[0] : value) as { short_name?: string | null; name?: string | null } | null;
  return team?.short_name ?? team?.name ?? fallback;
}

export default async function AdminPage() {
  if (!process.env.NEXT_PUBLIC_SUPABASE_URL || !process.env.NEXT_PUBLIC_SUPABASE_ANON_KEY) redirect("/login");
  const supabase = await createClient();
  const { data: { user } } = await supabase.auth.getUser();
  if (!user) redirect("/login");

  const { data: profile } = await supabase.from("profiles").select("is_admin").eq("id", user.id).maybeSingle();
  if (!profile?.is_admin) redirect("/");

  const [{ data: profiles }, { data: matches }] = await Promise.all([
    supabase.from("profiles").select("id, email, full_name, plan_name, is_active, subscription_expires_at, created_at"),
    supabase.from("matches").select("id, created_by, status, venue, match_date, team_a:teams!team_a_id(name, short_name), team_b:teams!team_b_id(name, short_name)").order("match_date", { ascending: false }),
  ]);

  const users: AdminUser[] = (profiles ?? []).map((row) => ({
    id: row.id,
    email: row.email ?? "",
    name: row.full_name ?? "",
    planName: row.plan_name ?? "trial",
    isActive: row.is_active,
    subscriptionExpiresAt: row.subscription_expires_at,
    createdAt: row.created_at,
  }));
  const monitoredMatches: MonitoredMatch[] = (matches ?? []).map((row) => ({
    id: row.id,
    createdBy: row.created_by,
    status: row.status,
    venue: row.venue,
    matchDate: row.match_date,
    teamA: teamLabel(row.team_a, "Team A"),
    teamB: teamLabel(row.team_b, "Team B"),
  }));

  return <AdminDashboard initialUsers={users} matches={monitoredMatches} />;
}
