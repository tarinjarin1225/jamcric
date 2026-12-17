import { NextResponse } from "next/server";
import { createClient } from "@/lib/supabase/server";

const plans = new Set(["trial", "monthly", "yearly", "lifetime"]);

export async function PATCH(request: Request, { params }: { params: { userId: string } }) {
  const supabase = await createClient();
  const { data: { user } } = await supabase.auth.getUser();
  if (!user) return NextResponse.json({ error: "Sign in required." }, { status: 401 });
  const { data: profile } = await supabase.from("profiles").select("is_admin").eq("id", user.id).maybeSingle();
  if (!profile?.is_admin) return NextResponse.json({ error: "Admin access required." }, { status: 403 });

  let body: unknown;
  try { body = await request.json(); } catch { return NextResponse.json({ error: "Invalid request." }, { status: 400 }); }
  if (!body || typeof body !== "object") return NextResponse.json({ error: "Invalid request." }, { status: 400 });
  const input = body as Record<string, unknown>;
  const update: Record<string, string | boolean | null> = {};
  if (typeof input.isActive === "boolean") update.is_active = input.isActive;
  if (typeof input.planName === "string" && plans.has(input.planName)) update.plan_name = input.planName;
  if (input.subscriptionExpiresAt === null || typeof input.subscriptionExpiresAt === "string") {
    const parsed = input.subscriptionExpiresAt === null ? null : new Date(input.subscriptionExpiresAt);
    if (parsed && Number.isNaN(parsed.getTime())) return NextResponse.json({ error: "Invalid expiry date." }, { status: 400 });
    update.subscription_expires_at = parsed?.toISOString() ?? null;
  }
  if (!Object.keys(update).length) return NextResponse.json({ error: "No valid changes supplied." }, { status: 400 });
  const { error } = await supabase.from("profiles").update(update).eq("id", params.userId);
  if (error) return NextResponse.json({ error: error.message }, { status: 400 });
  return NextResponse.json({ ok: true });
}
