/* eslint-disable @next/next/no-img-element */
"use client";

import Link from "next/link";
import { useRouter } from "next/navigation";
import { useEffect, useState, type ChangeEvent, type FormEvent } from "react";
import { createClient } from "@/lib/supabase/client";
import { uploadImage } from "@/lib/supabase/storage";
import { teamLogoDataUrl } from "@/lib/teamLogo";

interface TeamCreateFormProps {
  ownerId: string;
}

export default function TeamCreateForm({ ownerId }: TeamCreateFormProps) {
  const router = useRouter();
  const [name, setName] = useState("");
  const [shortName, setShortName] = useState("");
  const [description, setDescription] = useState("");
  const [logoFile, setLogoFile] = useState<File | null>(null);
  const [errorMessage, setErrorMessage] = useState("");
  const [isSubmitting, setIsSubmitting] = useState(false);
  const [logoStyle, setLogoStyle] = useState(0);
  const [filePreview, setFilePreview] = useState("");

  useEffect(() => {
    if (!logoFile) { setFilePreview(""); return; }
    const url = URL.createObjectURL(logoFile);
    setFilePreview(url);
    return () => URL.revokeObjectURL(url);
  }, [logoFile]);

  function handleShortNameChange(event: ChangeEvent<HTMLInputElement>) {
    setShortName(event.target.value.toUpperCase().slice(0, 5));
  }

  async function handleSubmit(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    setErrorMessage("");

    if (!name.trim() || !shortName.trim()) {
      setErrorMessage("Team name and short name are required.");
      return;
    }

    setIsSubmitting(true);
    try {
      const supabase = createClient();
      const logoUrl = logoFile ? await uploadImage(logoFile) : teamLogoDataUrl(shortName || name, logoStyle);
      const { data, error } = await supabase
        .from("teams")
        .insert({
          name: name.trim(),
          short_name: shortName.trim().toUpperCase(),
          description: description.trim() || null,
          logo_url: logoUrl,
          owner_id: ownerId,
        })
        .select("id")
        .single();

      if (error) throw error;
      router.push(`/teams/${data.id}`);
      router.refresh();
    } catch (error) {
      setErrorMessage(error instanceof Error ? error.message : "Could not create the team. Please try again.");
    } finally {
      setIsSubmitting(false);
    }
  }

  return (
    <section className="mx-auto max-w-2xl">
      <Link href="/teams" className="text-sm font-semibold text-slate-400 transition hover:text-emerald-300">← All teams</Link>
      <div className="mt-4 rounded-2xl border border-white/10 bg-[#111a2b] p-5 sm:p-8">
        <p className="text-xs font-bold uppercase tracking-[0.18em] text-[#10B981]">Squad setup</p>
        <h1 className="mt-2 text-2xl font-black tracking-tight text-white sm:text-3xl">Create a team</h1>
        <p className="mt-2 text-sm leading-6 text-slate-400">Add your team details and get your players ready for the next match.</p>

        <form onSubmit={handleSubmit} className="mt-7 space-y-5">
          <label className="block space-y-1.5 text-sm font-semibold text-slate-300">
            Team Name <span className="text-rose-300">*</span>
            <input required maxLength={80} value={name} onChange={(event) => setName(event.target.value)} placeholder="e.g. Sylhet Strikers" className="min-h-11 w-full rounded-lg border border-white/10 bg-[#0B1120] px-3 text-white outline-none transition placeholder:text-slate-600 focus:border-emerald-400/60 focus:ring-2 focus:ring-emerald-400/10" />
          </label>

          <label className="block space-y-1.5 text-sm font-semibold text-slate-300">
            Short Name <span className="text-rose-300">*</span>
            <span className="relative block">
              <input required maxLength={5} value={shortName} onChange={handleShortNameChange} placeholder="e.g. SYL" className="min-h-11 w-full rounded-lg border border-white/10 bg-[#0B1120] px-3 pr-16 text-white uppercase outline-none transition placeholder:normal-case placeholder:text-slate-600 focus:border-emerald-400/60 focus:ring-2 focus:ring-emerald-400/10" />
              <span className="pointer-events-none absolute right-3 top-1/2 -translate-y-1/2 text-xs font-medium text-slate-500">{shortName.length}/5</span>
            </span>
          </label>

          <label className="block space-y-1.5 text-sm font-semibold text-slate-300">
            Team Logo <span className="font-normal text-slate-500">(upload or use the generated crest)</span>
            <input type="file" accept="image/*" onChange={(event) => setLogoFile(event.target.files?.[0] ?? null)} className="block min-h-11 w-full cursor-pointer rounded-lg border border-white/10 bg-[#0B1120] text-sm text-slate-400 file:mr-4 file:min-h-11 file:border-0 file:bg-white/[0.06] file:px-3 file:text-sm file:font-semibold file:text-slate-200 hover:file:bg-white/10" />
            {logoFile && <span className="block text-xs font-normal text-emerald-300">Selected: {logoFile.name}</span>}
            <span className="flex items-center gap-3 rounded-xl border border-white/10 bg-[#0B1120] p-3">
              {/* eslint-disable-next-line @next/next/no-img-element */}<img src={filePreview || teamLogoDataUrl(shortName || name, logoStyle)} alt="Team crest preview" className="h-16 w-16 rounded-xl object-cover" />
              <span className="flex-1 text-xs font-normal text-slate-400">{logoFile ? "Custom logo selected" : "Automatic broadcast crest · saved with your team"}</span>
              {!logoFile && <button type="button" onClick={() => setLogoStyle((style) => style + 1)} className="rounded-lg border border-emerald-400/30 px-3 py-2 text-xs font-bold text-emerald-200">Shuffle</button>}
            </span>
          </label>

          <label className="block space-y-1.5 text-sm font-semibold text-slate-300">
            Description <span className="font-normal text-slate-500">(optional)</span>
            <textarea rows={4} maxLength={500} value={description} onChange={(event) => setDescription(event.target.value)} placeholder="Tell players a little about your team…" className="w-full resize-y rounded-lg border border-white/10 bg-[#0B1120] px-3 py-2.5 text-white outline-none transition placeholder:text-slate-600 focus:border-emerald-400/60 focus:ring-2 focus:ring-emerald-400/10" />
          </label>

          {errorMessage && <p role="alert" className="rounded-lg border border-rose-400/20 bg-rose-400/10 px-3 py-2.5 text-sm leading-5 text-rose-200">{errorMessage}</p>}

          <div className="flex flex-col-reverse gap-3 border-t border-white/[0.07] pt-5 sm:flex-row sm:justify-end">
            <Link href="/teams" className="inline-flex min-h-11 items-center justify-center rounded-lg border border-white/15 px-4 text-sm font-semibold text-slate-300 transition hover:bg-white/5">Cancel</Link>
            <button type="submit" disabled={isSubmitting} className="inline-flex min-h-11 items-center justify-center rounded-lg bg-[#10B981] px-5 text-sm font-bold text-[#052016] transition hover:bg-emerald-400 disabled:cursor-wait disabled:opacity-60">
              {isSubmitting ? "Creating team…" : "Create Team"}
            </button>
          </div>
        </form>
      </div>
    </section>
  );
}
