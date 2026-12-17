"use client";

import { useRouter } from "next/navigation";
import { useState, type ChangeEvent, type KeyboardEvent, type MouseEvent } from "react";
import { createClient } from "@/lib/supabase/client";
import { uploadImage } from "@/lib/supabase/storage";

const inputClass = "min-h-11 w-full rounded-lg border border-amber-100/10 bg-[#090f27] px-3 text-sm text-white outline-none focus:border-amber-300/50";

export default function CreateTournamentForm() {
  const router = useRouter();
  const [name, setName] = useState("");
  const [overs, setOvers] = useState("10");
  const [logoFile, setLogoFile] = useState<File | null>(null);
  const [error, setError] = useState("");
  const [busy, setBusy] = useState(false);

  async function submit() {
    setError("");
    if (!name.trim()) { setError("Enter a tournament name."); return; }
    if (!Number.isInteger(Number(overs)) || Number(overs) < 1 || Number(overs) > 100) { setError("Overs must be a whole number from 1 to 100."); return; }
    setBusy(true);
    try {
      const supabase = createClient();
      const { data: { user }, error: authError } = await supabase.auth.getUser();
      if (authError) throw authError;
      if (!user) throw new Error("Please sign in again before creating a tournament.");

      // No storage request is made unless a logo file was selected.
      const logoUrl = logoFile ? await uploadImage(logoFile, "tournament-logos") : null;
      const { data, error: saveError } = await supabase.from("tournaments").insert({
        owner_id: user.id,
        name: name.trim(),
        overs_per_innings: Number(overs),
        logo_url: logoUrl,
      }).select("id").single();
      if (saveError) throw new Error(`Could not create tournament: ${saveError.message}`);
      router.push(`/tournaments/${data.id}`); router.refresh();
    } catch (cause) {
      const message = cause instanceof Error ? cause.message : String(cause);
      setError(message.startsWith("Could not create tournament:") ? message : `Could not create tournament: ${message}`);
    }
    finally { setBusy(false); }
  }

  function submitOnEnter(event: KeyboardEvent<HTMLInputElement>) {
    if (event.key === "Enter") { event.preventDefault(); event.stopPropagation(); void submit(); }
  }

  function submitFromButton(event: MouseEvent<HTMLButtonElement>) {
    event.preventDefault(); event.stopPropagation(); void submit();
  }

  return <section aria-label="Create a tournament" className="grid gap-3 rounded-2xl border border-amber-300/15 bg-[#111a35] p-4 sm:grid-cols-[1fr_130px_1fr_auto] sm:items-end">
    <label className="space-y-1.5 text-xs font-bold uppercase tracking-wider text-amber-100/70">Tournament name<input aria-required="true" maxLength={100} value={name} onKeyDown={submitOnEnter} onChange={(e) => setName(e.target.value)} placeholder="e.g. JamCric Premier Cup" className={inputClass} /></label>
    <label className="space-y-1.5 text-xs font-bold uppercase tracking-wider text-amber-100/70">Overs<input aria-required="true" type="number" min={1} max={100} value={overs} onKeyDown={submitOnEnter} onChange={(e) => setOvers(e.target.value)} className={inputClass} /></label>
    <label className="space-y-1.5 text-xs font-bold uppercase tracking-wider text-amber-100/70">Tournament logo <span className="normal-case tracking-normal">(optional)</span><input type="file" accept="image/*" onChange={(event: ChangeEvent<HTMLInputElement>) => setLogoFile(event.target.files?.[0] ?? null)} className="min-h-11 w-full rounded-lg border border-white/10 bg-[#090f27] text-xs text-slate-300 file:mr-3 file:min-h-11 file:border-0 file:bg-white/10 file:px-3 file:text-xs" /></label>
    <button type="button" onClick={submitFromButton} disabled={busy} className="min-h-11 rounded-lg bg-amber-300 px-5 text-sm font-black text-[#211706] hover:bg-amber-200 disabled:opacity-60">{busy ? "Creating…" : "Create tournament"}</button>
    {error && <p role="alert" className="text-sm text-rose-300 sm:col-span-4">{error}</p>}
  </section>;
}
