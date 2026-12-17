"use client";

import { useRouter } from "next/navigation";
import { useState, type ChangeEvent, type FormEvent } from "react";
import { createClient } from "@/lib/supabase/client";
import { uploadImage } from "@/lib/supabase/storage";

const inputClass = "min-h-11 w-full rounded-lg border border-amber-100/10 bg-[#090f27] px-3 text-sm text-white outline-none focus:border-amber-300/50";

export default function CreateTournamentForm({ ownerId }: { ownerId: string }) {
  const router = useRouter();
  const [name, setName] = useState("");
  const [overs, setOvers] = useState("10");
  const [logoFile, setLogoFile] = useState<File | null>(null);
  const [error, setError] = useState("");
  const [busy, setBusy] = useState(false);

  async function submit(event: FormEvent<HTMLFormElement>) {
    event.preventDefault(); setError(""); setBusy(true);
    try {
      const logoUrl = logoFile ? await uploadImage(logoFile, "tournament-logos") : null;
      const { data, error: saveError } = await createClient().from("tournaments").insert({
        owner_id: ownerId, name: name.trim(), logo_url: logoUrl,
        overs_per_innings: Number(overs), overlay_mode: "live_score",
      }).select("id").single();
      if (saveError) throw saveError;
      router.push(`/tournaments/${data.id}`); router.refresh();
    } catch (cause) { setError(cause instanceof Error ? cause.message : "Could not create the tournament."); }
    finally { setBusy(false); }
  }

  return <form onSubmit={submit} className="grid gap-3 rounded-2xl border border-amber-300/15 bg-[#111a35] p-4 sm:grid-cols-[1fr_130px_1fr_auto] sm:items-end">
    <label className="space-y-1.5 text-xs font-bold uppercase tracking-wider text-amber-100/70">Tournament name<input required maxLength={100} value={name} onChange={(e) => setName(e.target.value)} placeholder="e.g. JamCric Premier Cup" className={inputClass} /></label>
    <label className="space-y-1.5 text-xs font-bold uppercase tracking-wider text-amber-100/70">Overs<input required type="number" min={1} max={100} value={overs} onChange={(e) => setOvers(e.target.value)} className={inputClass} /></label>
    <label className="space-y-1.5 text-xs font-bold uppercase tracking-wider text-amber-100/70">Tournament logo <span className="normal-case tracking-normal">(optional)</span><input type="file" accept="image/*" onChange={(event: ChangeEvent<HTMLInputElement>) => setLogoFile(event.target.files?.[0] ?? null)} className="min-h-11 w-full rounded-lg border border-white/10 bg-[#090f27] text-xs text-slate-300 file:mr-3 file:min-h-11 file:border-0 file:bg-white/10 file:px-3 file:text-xs" /></label>
    <button disabled={busy} className="min-h-11 rounded-lg bg-amber-300 px-5 text-sm font-black text-[#211706] hover:bg-amber-200 disabled:opacity-60">{busy ? "Creating…" : "Create tournament"}</button>
    {error && <p role="alert" className="text-sm text-rose-300 sm:col-span-4">{error}</p>}
  </form>;
}
