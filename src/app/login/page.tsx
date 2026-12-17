"use client";

import Link from "next/link";
import { useState, type FormEvent } from "react";
import { useRouter } from "next/navigation";
import { Capacitor } from "@capacitor/core";
import { Browser } from "@capacitor/browser";
import { createClient } from "@/lib/supabase/client";

type AuthMode = "sign-in" | "sign-up";

export default function LoginPage() {
  const router = useRouter();
  const [mode, setMode] = useState<AuthMode>("sign-in");
  const [fullName, setFullName] = useState("");
  const [email, setEmail] = useState("");
  const [password, setPassword] = useState("");
  const [errorMessage, setErrorMessage] = useState("");
  const [successMessage, setSuccessMessage] = useState("");
  const [isSubmitting, setIsSubmitting] = useState(false);
  const [showResetForm, setShowResetForm] = useState(false);
  const [isResetting, setIsResetting] = useState(false);

  function selectMode(nextMode: AuthMode) {
    setMode(nextMode);
    setErrorMessage("");
    setSuccessMessage("");
  }

  async function handleSubmit(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    setErrorMessage("");
    setSuccessMessage("");

    if (!process.env.NEXT_PUBLIC_SUPABASE_URL || !process.env.NEXT_PUBLIC_SUPABASE_ANON_KEY) {
      setErrorMessage("Add your Supabase project URL and anon key to .env.local to enable authentication.");
      return;
    }

    setIsSubmitting(true);
    try {
      const supabase = createClient();

      if (mode === "sign-in") {
        const { error } = await supabase.auth.signInWithPassword({ email, password });
        if (error) throw error;
        router.push("/profile");
        router.refresh();
        return;
      }

      const { data, error } = await supabase.auth.signUp({
        email,
        password,
        options: { data: { full_name: fullName.trim() } },
      });
      if (error) throw error;

      if (data.session) {
        router.push("/profile");
        router.refresh();
        return;
      }

      setSuccessMessage("Account created. Check your email to confirm your address, then sign in.");
    } catch (error) {
      setErrorMessage(error instanceof Error ? error.message : "Something went wrong. Please try again.");
    } finally {
      setIsSubmitting(false);
    }
  }

  async function handleGoogleSignIn() {
    setErrorMessage("");
    if (!process.env.NEXT_PUBLIC_SUPABASE_URL || !process.env.NEXT_PUBLIC_SUPABASE_ANON_KEY) {
      setErrorMessage("Add your Supabase project URL and anon key to .env.local to enable authentication.");
      return;
    }
    setIsSubmitting(true);
    try {
      const isNative = Capacitor.isNativePlatform();
      const { data, error } = await createClient().auth.signInWithOAuth({
        provider: "google",
        options: isNative
          ? { redirectTo: "com.jamcric.app://auth/callback", skipBrowserRedirect: true }
          : { redirectTo: `${window.location.origin}/auth/callback` },
      });
      if (error) throw error;
      if (isNative && data.url) {
        await Browser.open({ url: data.url });
        return;
      }
    } catch (error) {
      setErrorMessage(error instanceof Error ? error.message : "Could not start Google sign in.");
      setIsSubmitting(false);
    }
  }

  async function handlePasswordReset(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    setErrorMessage("");
    setSuccessMessage("");
    if (!process.env.NEXT_PUBLIC_SUPABASE_URL || !process.env.NEXT_PUBLIC_SUPABASE_ANON_KEY) {
      setErrorMessage("Add your Supabase project URL and anon key to .env.local to enable authentication.");
      return;
    }
    setIsResetting(true);
    try {
      const { error } = await createClient().auth.resetPasswordForEmail(email, {
        redirectTo: `${window.location.origin}/auth/reset-password`,
      });
      if (error) throw error;
      setSuccessMessage("Password reset link sent to your email. Please check your inbox.");
      setShowResetForm(false);
    } catch (error) {
      setErrorMessage(error instanceof Error ? error.message : "Could not send a reset link. Please try again.");
    } finally {
      setIsResetting(false);
    }
  }

  return (
    <div className="mx-auto flex min-h-[65vh] max-w-md items-center justify-center py-8">
      <section className="w-full rounded-2xl border border-white/10 bg-[#111a2b] p-5 shadow-2xl shadow-black/20 sm:p-8">
        <div className="text-center">
          <div className="mx-auto flex h-12 w-12 items-center justify-center rounded-2xl bg-emerald-400/10 text-[#10B981]">
            <svg aria-hidden="true" viewBox="0 0 24 24" fill="none" className="h-6 w-6"><path d="M12 3 4 7v5c0 5 3.4 8 8 9 4.6-1 8-4 8-9V7l-8-4Z" stroke="currentColor" strokeWidth="1.6"/><path d="m8.5 12 2.2 2.2 4.8-5" stroke="currentColor" strokeWidth="1.6" strokeLinecap="round" strokeLinejoin="round"/></svg>
          </div>
          <h1 className="mt-4 text-2xl font-bold text-white">Welcome to JamCric</h1>
          <p className="mt-2 text-sm text-slate-400">Your Cricket. Your Score. Your Game.</p>
        </div>

        <div className="mt-7 grid grid-cols-2 rounded-xl bg-[#0B1120] p-1" role="tablist" aria-label="Account access">
          <button type="button" role="tab" aria-selected={mode === "sign-in"} onClick={() => selectMode("sign-in")} className={`min-h-10 rounded-lg text-sm font-semibold transition ${mode === "sign-in" ? "bg-[#1b293c] text-white shadow" : "text-slate-400 hover:text-white"}`}>
            Sign In
          </button>
          <button type="button" role="tab" aria-selected={mode === "sign-up"} onClick={() => selectMode("sign-up")} className={`min-h-10 rounded-lg text-sm font-semibold transition ${mode === "sign-up" ? "bg-[#1b293c] text-white shadow" : "text-slate-400 hover:text-white"}`}>
            Create Account
          </button>
        </div>

        <form onSubmit={handleSubmit} className="mt-6 space-y-4">
          {mode === "sign-up" && (
            <label className="block space-y-1.5 text-sm font-medium text-slate-300">
              Full Name
              <input autoComplete="name" required value={fullName} onChange={(event) => setFullName(event.target.value)} className="min-h-11 w-full rounded-lg border border-white/10 bg-[#0B1120] px-3 text-white outline-none transition placeholder:text-slate-600 focus:border-emerald-400/60 focus:ring-2 focus:ring-emerald-400/10" placeholder="Your name" />
            </label>
          )}
          <label className="block space-y-1.5 text-sm font-medium text-slate-300">
            Email
            <input type="email" autoComplete="email" required value={email} onChange={(event) => setEmail(event.target.value)} className="min-h-11 w-full rounded-lg border border-white/10 bg-[#0B1120] px-3 text-white outline-none transition placeholder:text-slate-600 focus:border-emerald-400/60 focus:ring-2 focus:ring-emerald-400/10" placeholder="you@example.com" />
          </label>
          {mode === "sign-in" && <div className="-mt-2 flex justify-end"><button type="button" onClick={() => { setShowResetForm((value) => !value); setErrorMessage(""); setSuccessMessage(""); }} className="text-xs font-semibold text-emerald-300 hover:text-emerald-200">Forgot password?</button></div>}
          <label className="block space-y-1.5 text-sm font-medium text-slate-300">
            Password
            <input type="password" autoComplete={mode === "sign-in" ? "current-password" : "new-password"} minLength={6} required value={password} onChange={(event) => setPassword(event.target.value)} className="min-h-11 w-full rounded-lg border border-white/10 bg-[#0B1120] px-3 text-white outline-none transition placeholder:text-slate-600 focus:border-emerald-400/60 focus:ring-2 focus:ring-emerald-400/10" placeholder="At least 6 characters" />
          </label>

          {errorMessage && <p role="alert" className="rounded-lg border border-rose-400/20 bg-rose-400/10 px-3 py-2.5 text-sm text-rose-200">{errorMessage}</p>}
          {successMessage && <p role="status" className="rounded-lg border border-emerald-400/20 bg-emerald-400/10 px-3 py-2.5 text-sm text-emerald-200">{successMessage}</p>}

          <button type="submit" disabled={isSubmitting} className="inline-flex min-h-12 w-full items-center justify-center rounded-lg bg-[#10B981] px-4 text-sm font-bold text-[#052016] transition hover:bg-emerald-400 disabled:cursor-wait disabled:opacity-60">
            {isSubmitting ? "Please wait…" : mode === "sign-in" ? "Sign In" : "Create Account"}
          </button>
        </form>

        {mode === "sign-in" && showResetForm && <form onSubmit={handlePasswordReset} className="mt-4 space-y-3 rounded-xl border border-white/10 bg-[#0B1120]/70 p-4">
          <label className="block space-y-1.5 text-sm font-medium text-slate-300">Email for reset link
            <input type="email" autoComplete="email" required value={email} onChange={(event) => setEmail(event.target.value)} className="mt-1.5 min-h-11 w-full rounded-lg border border-white/10 bg-[#0B1120] px-3 text-white outline-none placeholder:text-slate-600 focus:border-emerald-400/60" placeholder="you@example.com" />
          </label>
          <button type="submit" disabled={isResetting} className="inline-flex min-h-11 w-full items-center justify-center rounded-lg border border-emerald-400/30 bg-emerald-400/10 px-4 text-sm font-bold text-emerald-200 hover:bg-emerald-400/15 disabled:opacity-60">{isResetting ? "Sending…" : "Send Reset Link"}</button>
        </form>}

        <div className="my-5 flex items-center gap-3" aria-hidden="true"><span className="h-px flex-1 bg-white/10" /><span className="text-[10px] font-bold tracking-[0.2em] text-slate-500">OR</span><span className="h-px flex-1 bg-white/10" /></div>
        <button type="button" disabled={isSubmitting} onClick={() => void handleGoogleSignIn()} className="inline-flex min-h-12 w-full items-center justify-center gap-3 rounded-lg border border-white/15 bg-[#0B1120] px-4 text-sm font-semibold text-slate-100 transition hover:border-white/25 hover:bg-white/[0.04] disabled:opacity-60">
          <svg aria-hidden="true" viewBox="0 0 48 48" className="h-5 w-5"><path fill="#FFC107" d="M43.6 24.5c0-1.4-.1-2.8-.4-4.1H24v7.8h11a9.4 9.4 0 0 1-4.1 6.2v5.1h6.7c3.9-3.6 6-8.8 6-15Z"/><path fill="#FF3D00" d="M24 44c5.5 0 10.1-1.8 13.5-4.8l-6.7-5.1c-1.8 1.2-4 1.9-6.8 1.9-5.2 0-9.6-3.5-11.2-8.2H5.9v5.2A20 20 0 0 0 24 44Z"/><path fill="#4CAF50" d="M12.8 27.8a12 12 0 0 1 0-7.6V15H5.9a20 20 0 0 0 0 18l6.9-5.2Z"/><path fill="#1976D2" d="M24 12.1c3 0 5.7 1 7.8 3.1l5.8-5.8A19.4 19.4 0 0 0 24 4 20 20 0 0 0 5.9 15l6.9 5.2c1.6-4.7 6-8.1 11.2-8.1Z"/></svg>
          Continue with Google
        </button>

        <p className="mt-6 text-center text-xs leading-5 text-slate-500">By continuing, you agree to use JamCric to keep your cricket community scoring.</p>
        <p className="mt-4 text-center text-sm text-slate-400">Back to <Link href="/" className="font-semibold text-emerald-300 hover:text-emerald-200">JamCric home</Link></p>
      </section>
    </div>
  );
}
