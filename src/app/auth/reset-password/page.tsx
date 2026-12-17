"use client";

import Link from "next/link";
import { useState, type FormEvent } from "react";
import { useRouter } from "next/navigation";
import { createClient } from "@/lib/supabase/client";

export default function ResetPasswordPage() {
  const router = useRouter();
  const [password, setPassword] = useState("");
  const [confirmPassword, setConfirmPassword] = useState("");
  const [errorMessage, setErrorMessage] = useState("");
  const [isSubmitting, setIsSubmitting] = useState(false);

  async function handleSubmit(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    setErrorMessage("");
    if (password !== confirmPassword) { setErrorMessage("The passwords do not match."); return; }
    if (!process.env.NEXT_PUBLIC_SUPABASE_URL || !process.env.NEXT_PUBLIC_SUPABASE_ANON_KEY) {
      setErrorMessage("Authentication is not configured. Please contact support.");
      return;
    }
    setIsSubmitting(true);
    try {
      const { error } = await createClient().auth.updateUser({ password });
      if (error) throw error;
      router.replace("/matches");
      router.refresh();
    } catch (error) {
      setErrorMessage(error instanceof Error ? error.message : "Could not update your password. Please request a new reset link.");
      setIsSubmitting(false);
    }
  }

  return <div className="mx-auto flex min-h-[65vh] max-w-md items-center justify-center py-8">
    <section className="w-full rounded-2xl border border-white/10 bg-[#111a2b] p-5 shadow-2xl shadow-black/20 sm:p-8">
      <p className="text-xs font-bold uppercase tracking-[0.18em] text-emerald-300">Account recovery</p>
      <h1 className="mt-2 text-2xl font-bold text-white">Set a new password</h1>
      <p className="mt-2 text-sm leading-6 text-slate-400">Choose a new password for your JamCric account.</p>
      <form onSubmit={handleSubmit} className="mt-6 space-y-4">
        <label className="block space-y-1.5 text-sm font-medium text-slate-300">New Password
          <input type="password" autoComplete="new-password" minLength={6} required value={password} onChange={(event) => setPassword(event.target.value)} className="min-h-11 w-full rounded-lg border border-white/10 bg-[#0B1120] px-3 text-white outline-none focus:border-emerald-400/60" placeholder="At least 6 characters" />
        </label>
        <label className="block space-y-1.5 text-sm font-medium text-slate-300">Confirm New Password
          <input type="password" autoComplete="new-password" minLength={6} required value={confirmPassword} onChange={(event) => setConfirmPassword(event.target.value)} className="min-h-11 w-full rounded-lg border border-white/10 bg-[#0B1120] px-3 text-white outline-none focus:border-emerald-400/60" placeholder="Enter the password again" />
        </label>
        {errorMessage && <p role="alert" className="rounded-lg border border-rose-400/20 bg-rose-400/10 px-3 py-2.5 text-sm text-rose-200">{errorMessage}</p>}
        <button type="submit" disabled={isSubmitting} className="inline-flex min-h-12 w-full items-center justify-center rounded-lg bg-[#10B981] px-4 text-sm font-bold text-[#052016] transition hover:bg-emerald-400 disabled:opacity-60">{isSubmitting ? "Updating…" : "Update Password"}</button>
      </form>
      <p className="mt-5 text-center text-sm text-slate-400"><Link href="/login" className="font-semibold text-emerald-300 hover:text-emerald-200">Return to sign in</Link></p>
    </section>
  </div>;
}
