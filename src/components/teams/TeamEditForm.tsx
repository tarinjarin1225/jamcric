/* eslint-disable @next/next/no-img-element */
"use client";

import { useRouter } from "next/navigation";
import { useEffect, useRef, useState, type ChangeEvent, type FormEvent } from "react";
import { createClient } from "@/lib/supabase/client";
import { uploadImage } from "@/lib/supabase/storage";
import { teamLogoDataUrl } from "@/lib/teamLogo";

interface TeamEditFormProps {
  teamId: string;
  name: string;
  shortName: string;
  description: string;
  logoUrl: string | null;
}

export default function TeamEditForm({ teamId, name, shortName, description, logoUrl }: TeamEditFormProps) {
  const router = useRouter();
  const [isEditing, setIsEditing] = useState(false);
  const [teamName, setTeamName] = useState(name);
  const [teamShortName, setTeamShortName] = useState(shortName);
  const [teamDescription, setTeamDescription] = useState(description);
  const [logoFile, setLogoFile] = useState<File | null>(null);
  const [errorMessage, setErrorMessage] = useState("");
  const [isSaving, setIsSaving] = useState(false);
  const [logoStyle, setLogoStyle] = useState(0);
  const [filePreview, setFilePreview] = useState("");
  const hasGeneratedLogo = logoUrl?.startsWith("data:image/svg+xml,") ?? false;
  const logoInputRef = useRef<HTMLInputElement>(null);

  useEffect(() => {
    setTeamName(name);
    setTeamShortName(shortName);
    setTeamDescription(description);
  }, [name, shortName, description]);

  useEffect(() => {
    if (!logoFile) { setFilePreview(""); return; }
    const url = URL.createObjectURL(logoFile);
    setFilePreview(url);
    return () => URL.revokeObjectURL(url);
  }, [logoFile]);

  function updateShortName(event: ChangeEvent<HTMLInputElement>) {
    setTeamShortName(event.target.value.toUpperCase().slice(0, 5));
  }

  async function saveTeam(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    setErrorMessage("");
    setIsSaving(true);

    try {
      const nextLogoUrl = logoFile ? await uploadImage(logoFile, "team-logos") : (hasGeneratedLogo || !logoUrl ? teamLogoDataUrl(teamShortName || teamName, logoStyle) : logoUrl);
      const { error } = await createClient()
        .from("teams")
        .update({
          name: teamName.trim(),
          short_name: teamShortName.trim().toUpperCase(),
          description: teamDescription.trim() || null,
          logo_url: nextLogoUrl,
        })
        .eq("id", teamId);

      if (error) throw error;
      setIsEditing(false);
      setLogoFile(null);
      if (logoInputRef.current) logoInputRef.current.value = "";
      router.refresh();
    } catch (error) {
      setErrorMessage(error instanceof Error ? error.message : "Could not update the team.");
    } finally {
      setIsSaving(false);
    }
  }

  return (
    <div className="mt-4">
      <button type="button" aria-expanded={isEditing} onClick={() => { setIsEditing((open) => !open); setErrorMessage(""); }} className="inline-flex min-h-9 items-center justify-center rounded-lg border border-white/15 px-3 text-xs font-semibold text-slate-200 transition hover:border-emerald-400/40 hover:bg-white/5">
        {isEditing ? "Close editor" : "Edit Team"}
      </button>

      {isEditing && (
        <form onSubmit={saveTeam} className="mt-4 rounded-xl border border-emerald-400/20 bg-[#0B1120]/70 p-4 sm:p-5">
          <h2 className="text-base font-bold text-white">Edit team details</h2>
          <div className="mt-4 grid gap-4 sm:grid-cols-2">
            <label className="space-y-1.5 text-sm font-semibold text-slate-300">
              Team Name
              <input required maxLength={80} value={teamName} onChange={(event) => setTeamName(event.target.value)} className="min-h-10 w-full rounded-lg border border-white/10 bg-[#111a2b] px-3 text-white outline-none focus:border-emerald-400/60" />
            </label>
            <label className="space-y-1.5 text-sm font-semibold text-slate-300">
              Short Name
              <input required maxLength={5} value={teamShortName} onChange={updateShortName} className="min-h-10 w-full rounded-lg border border-white/10 bg-[#111a2b] px-3 uppercase text-white outline-none focus:border-emerald-400/60" />
            </label>
            <label className="space-y-1.5 text-sm font-semibold text-slate-300 sm:col-span-2">
              Description <span className="font-normal text-slate-500">(optional)</span>
              <textarea rows={3} maxLength={500} value={teamDescription} onChange={(event) => setTeamDescription(event.target.value)} className="w-full rounded-lg border border-white/10 bg-[#111a2b] px-3 py-2.5 text-white outline-none focus:border-emerald-400/60" />
            </label>
            <label className="space-y-1.5 text-sm font-semibold text-slate-300 sm:col-span-2">
              Team Logo <span className="font-normal text-slate-500">(custom upload or generated crest)</span>
              <input ref={logoInputRef} type="file" accept="image/*" onChange={(event) => setLogoFile(event.target.files?.[0] ?? null)} className="block min-h-10 w-full cursor-pointer rounded-lg border border-white/10 bg-[#111a2b] text-sm font-normal text-slate-400 file:mr-3 file:min-h-10 file:border-0 file:bg-white/[0.06] file:px-3 file:text-sm file:font-semibold file:text-slate-200" />
              {logoFile && <span className="block text-xs font-normal text-emerald-300">Selected: {logoFile.name}</span>}
              <span className="flex items-center gap-3 rounded-xl border border-white/10 bg-[#0B1120] p-3">
                {/* eslint-disable-next-line @next/next/no-img-element */}<img src={filePreview || (hasGeneratedLogo || !logoUrl ? teamLogoDataUrl(teamShortName || teamName, logoStyle) : logoUrl)} alt="Team crest preview" className="h-16 w-16 rounded-xl object-cover" />
                <span className="flex-1 text-xs font-normal text-slate-400">{logoFile ? "Custom logo selected" : hasGeneratedLogo || !logoUrl ? "Generated crest · saved with your team" : "Current team logo"}</span>
                {!logoFile && (hasGeneratedLogo || !logoUrl) && <button type="button" onClick={() => setLogoStyle((style) => style + 1)} className="rounded-lg border border-emerald-400/30 px-3 py-2 text-xs font-bold text-emerald-200">Shuffle</button>}
              </span>
            </label>
          </div>
          {errorMessage && <p role="alert" className="mt-4 rounded-lg border border-rose-400/20 bg-rose-400/10 px-3 py-2 text-sm text-rose-200">{errorMessage}</p>}
          <div className="mt-4 flex justify-end">
            <button type="submit" disabled={isSaving} className="min-h-10 rounded-lg bg-[#10B981] px-4 text-sm font-bold text-[#052016] transition hover:bg-emerald-400 disabled:opacity-60">{isSaving ? "Saving…" : "Save Changes"}</button>
          </div>
        </form>
      )}
    </div>
  );
}
