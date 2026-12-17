"use client";

import Link from "next/link";
import { useState } from "react";
import MatchDeleteMenu from "@/components/matches/MatchDeleteMenu";

export type MatchStatus = "scheduled" | "live" | "innings_break" | "completed" | "abandoned";

export interface MatchTeam {
  id: string;
  name: string;
  short_name: string | null;
  logo_url: string | null;
}

export interface MatchListItem {
  id: string;
  created_by: string;
  team_a: MatchTeam | null;
  team_b: MatchTeam | null;
  venue: string | null;
  match_date: string;
  cricket_format: "Tape Ball" | "Leather Ball";
  total_overs: number;
  status: MatchStatus;
  result_summary: string | null;
}

const filters = [
  { label: "All", value: "all" },
  { label: "Live", value: "live" },
  { label: "Scheduled", value: "scheduled" },
  { label: "Completed", value: "completed" },
] as const;

function teamName(team: MatchTeam | null) {
  return team?.short_name || team?.name || "Team";
}

function formatMatchDate(value: string) {
  const date = new Date(value);
  if (Number.isNaN(date.getTime())) return "Date to be announced";
  return new Intl.DateTimeFormat("en-US", { dateStyle: "medium", timeStyle: "short" }).format(date);
}

function TeamDisplay({ team }: { team: MatchTeam | null }) {
  return (
    <div className="flex min-w-0 flex-1 flex-col items-center text-center">
      {team?.logo_url ? (
        // eslint-disable-next-line @next/next/no-img-element
        <img src={team.logo_url} alt="" className="h-12 w-12 rounded-xl border border-white/10 bg-[#0B1120] object-cover" />
      ) : (
        <span aria-hidden="true" className="flex h-12 w-12 items-center justify-center rounded-xl border border-emerald-400/20 bg-emerald-400/10 px-1 text-xs font-black tracking-wide text-emerald-300">{teamName(team).slice(0, 5).toUpperCase()}</span>
      )}
      <span className="mt-2 line-clamp-2 text-sm font-bold text-white">{team?.name ?? "Team"}</span>
      {team?.short_name && <span className="mt-0.5 text-[10px] font-bold tracking-[0.12em] text-slate-500">{team.short_name}</span>}
    </div>
  );
}

function statusStyle(status: MatchStatus) {
  if (status === "live") return "border-rose-400/20 bg-rose-400/10 text-rose-300";
  if (status === "completed") return "border-slate-400/20 bg-slate-400/10 text-slate-300";
  if (status === "abandoned") return "border-rose-400/20 bg-rose-400/10 text-rose-300";
  if (status === "innings_break") return "border-amber-400/20 bg-amber-400/10 text-amber-200";
  return "border-emerald-400/20 bg-emerald-400/10 text-emerald-300";
}

export default function MatchList({ matches, ownerId }: { matches: MatchListItem[]; ownerId: string }) {
  const [activeFilter, setActiveFilter] = useState<(typeof filters)[number]["value"]>("all");
  const visibleMatches = matches.filter((match) => {
    if (activeFilter === "all") return true;
    if (activeFilter === "live") return match.status === "live" || match.status === "innings_break";
    return match.status === activeFilter;
  });

  return (
    <>
      <div role="tablist" aria-label="Filter matches" className="flex max-w-full gap-1 overflow-x-auto rounded-xl border border-white/10 bg-[#111a2b] p-1">
        {filters.map((filter) => (
          <button key={filter.value} type="button" role="tab" aria-selected={activeFilter === filter.value} onClick={() => setActiveFilter(filter.value)} className={`min-h-10 shrink-0 rounded-lg px-4 text-sm font-semibold transition ${activeFilter === filter.value ? "bg-[#10B981] text-[#052016]" : "text-slate-400 hover:bg-white/5 hover:text-white"}`}>
            {filter.label}
            {filter.value === "all" && <span className="ml-1.5 opacity-70">{matches.length}</span>}
          </button>
        ))}
      </div>

      {visibleMatches.length === 0 ? (
        <div className="rounded-2xl border border-dashed border-white/15 bg-white/[0.02] px-5 py-12 text-center">
          <h2 className="font-semibold text-white">No {activeFilter === "all" ? "matches" : activeFilter + " matches"} yet</h2>
          <p className="mt-2 text-sm text-slate-400">Create a match to get the game on the board.</p>
        </div>
      ) : (
        <div className="grid gap-4 lg:grid-cols-2">
          {visibleMatches.map((match) => {
            const scorerHref = match.status === "scheduled"
              ? `/matches/${match.id}/setup`
              : match.status === "live"
                ? `/scorer/${match.id}`
                : null;
            const scorerLabel = match.status === "scheduled" ? "Setup Match" : "Open Scorer";
            return (
              <article key={match.id} className="rounded-2xl border border-white/10 bg-[#111a2b] p-5 transition hover:border-white/15 sm:p-6">
                <div className="flex flex-wrap items-center justify-between gap-3">
                  <span className={`rounded-full border px-2.5 py-1 text-[10px] font-bold uppercase tracking-[0.12em] ${statusStyle(match.status)}`}>
                    {match.status.replaceAll("_", " ")}
                  </span>
                  <span className="rounded-md border border-white/10 px-2.5 py-1 text-xs font-medium text-slate-300">{match.cricket_format} · {match.total_overs} Overs</span>
                  {match.created_by === ownerId && <MatchDeleteMenu matchId={match.id} />}
                </div>

                <div className="mt-6 flex items-center gap-2 sm:gap-4">
                  <TeamDisplay team={match.team_a} />
                  <span className="shrink-0 rounded-full border border-white/10 px-2 py-1 text-[10px] font-bold text-slate-500">VS</span>
                  <TeamDisplay team={match.team_b} />
                </div>

                <div className="mt-5 flex flex-wrap items-center justify-between gap-2 border-t border-white/[0.07] pt-4 text-xs text-slate-400">
                  <span>{match.venue || "Venue to be announced"}</span>
                  <time dateTime={match.match_date}>{formatMatchDate(match.match_date)}</time>
                </div>
                {match.result_summary && <p className="mt-3 text-sm text-slate-300">{match.result_summary}</p>}

                <div className="mt-5 flex flex-col gap-2 min-[420px]:flex-row">
                  {scorerHref && <Link href={scorerHref} className="inline-flex min-h-10 flex-1 items-center justify-center rounded-lg bg-[#10B981] px-3 text-sm font-bold text-[#052016] transition hover:bg-emerald-400">{scorerLabel}</Link>}
                  <Link href={`/live/${match.id}`} className="inline-flex min-h-10 flex-1 items-center justify-center rounded-lg border border-white/15 px-3 text-sm font-semibold text-slate-200 transition hover:border-emerald-400/40 hover:bg-white/5">Match Centre</Link>
                </div>
              </article>
            );
          })}
        </div>
      )}
    </>
  );
}
