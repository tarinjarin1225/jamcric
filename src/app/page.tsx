import Link from "next/link";
import { overlayThemes } from "@/lib/overlayThemes";
import { createClient } from "@/lib/supabase/server";

interface HomeMatchPreview {
  id: string;
  status: string;
  home: string;
  away: string;
  format: string;
  venue: string;
  score?: string;
  overs?: string;
}

function ArrowIcon() {
  return (
    <svg aria-hidden="true" viewBox="0 0 20 20" fill="none" className="h-4 w-4">
      <path d="M4 10h12m-5-5 5 5-5 5" stroke="currentColor" strokeWidth="1.7" strokeLinecap="round" strokeLinejoin="round" />
    </svg>
  );
}

export default async function Home() {
  let matches: HomeMatchPreview[] = [];
  if (process.env.NEXT_PUBLIC_SUPABASE_URL && process.env.NEXT_PUBLIC_SUPABASE_ANON_KEY) {
    try {
      const supabase = await createClient();
      const { data: { user } } = await supabase.auth.getUser();
      if (user) {
        const { data } = await supabase.from("matches")
          .select("id, status, cricket_format, total_overs, balls_per_over, venue, team_a:teams!team_a_id(name, short_name), team_b:teams!team_b_id(name, short_name), innings(total_runs, wickets, legal_balls)")
          .eq("created_by", user.id)
          .order("match_date", { ascending: false })
          .limit(2);
        matches = (data ?? []).map((match) => {
          const teamA = Array.isArray(match.team_a) ? match.team_a[0] : match.team_a;
          const teamB = Array.isArray(match.team_b) ? match.team_b[0] : match.team_b;
          const innings = Array.isArray(match.innings) ? match.innings[0] : null;
          const ballsPerOver = Math.max(match.balls_per_over ?? 6, 1);
          return {
            id: match.id,
            status: match.status === "live" ? "LIVE" : match.status === "scheduled" ? "UPCOMING" : match.status.toUpperCase(),
            home: teamA?.short_name || teamA?.name || "Team A",
            away: teamB?.short_name || teamB?.name || "Team B",
            format: `${match.cricket_format} • ${match.total_overs} Overs`,
            venue: match.venue || "Venue to be announced",
            score: innings ? `${teamA?.short_name || teamA?.name || "Batting"} ${innings.total_runs}/${innings.wickets}` : undefined,
            overs: innings ? `${Math.floor(innings.legal_balls / ballsPerOver)}.${innings.legal_balls % ballsPerOver} ov` : undefined,
          };
        });
      }
    } catch {
      matches = [];
    }
  }
  return (
    <div className="space-y-14 sm:space-y-20">
      <section className="relative isolate overflow-hidden rounded-3xl border border-white/10 bg-gradient-to-br from-[#111d32] via-[#0d1729] to-[#0b1120] px-5 py-12 sm:px-10 sm:py-16 lg:px-16 lg:py-20">
        <div aria-hidden="true" className="absolute -right-20 -top-24 -z-10 h-80 w-80 rounded-full bg-emerald-500/10 blur-3xl" />
        <div aria-hidden="true" className="absolute -bottom-36 right-1/4 -z-10 h-72 w-72 rounded-full bg-amber-500/[0.07] blur-3xl" />

        <div className="max-w-3xl">
          <span className="inline-flex items-center gap-2 rounded-full border border-emerald-400/20 bg-emerald-400/[0.08] px-3 py-1.5 text-[10px] font-bold tracking-[0.16em] text-emerald-300 sm:text-xs">
            <span className="h-1.5 w-1.5 rounded-full bg-[#10B981]" />
            TAPE BALL &amp; LEATHER BALL READY
          </span>

          <h1 className="mt-6 text-5xl font-black tracking-tight text-white sm:text-7xl lg:text-8xl">
            Jam<span className="text-[#10B981]">Cric</span>
          </h1>
          <p className="mt-3 text-lg font-semibold text-slate-200 sm:text-2xl">
            Your Cricket. Your Score. Your Game.
          </p>
          <p className="mt-5 max-w-2xl text-sm leading-6 text-slate-400 sm:text-base sm:leading-7">
            Score every ball live and bring the action to your audience with instant scoreboard overlays for OBS, YouTube Live, and Facebook Live.
          </p>

          <div className="mt-8 flex flex-col gap-3 min-[420px]:flex-row">
            <Link
              href="/matches"
              className="inline-flex min-h-12 items-center justify-center gap-2 rounded-xl bg-[#10B981] px-5 font-bold text-[#052016] shadow-lg shadow-emerald-950/30 transition hover:bg-emerald-400 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-emerald-300 focus-visible:ring-offset-2 focus-visible:ring-offset-[#0B1120]"
            >
              Start Live Scoring <ArrowIcon />
            </Link>
            <Link
              href="/teams"
              className="inline-flex min-h-12 items-center justify-center gap-2 rounded-xl border border-slate-600 bg-white/[0.03] px-5 font-semibold text-slate-100 transition hover:border-slate-400 hover:bg-white/[0.07] focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-slate-400 focus-visible:ring-offset-2 focus-visible:ring-offset-[#0B1120]"
            >
              Manage Teams
            </Link>
          </div>
        </div>
      </section>

      <section aria-labelledby="matches-heading">
        <div className="mb-5 flex items-end justify-between gap-4">
          <div>
            <p className="text-xs font-bold uppercase tracking-[0.18em] text-[#10B981]">On the pitch</p>
            <h2 id="matches-heading" className="mt-2 text-2xl font-bold tracking-tight text-white sm:text-3xl">Live &amp; Upcoming Matches</h2>
          </div>
          <Link href="/matches" className="mb-1 inline-flex shrink-0 items-center gap-1.5 text-sm font-semibold text-slate-300 transition hover:text-[#10B981]">
            All matches <ArrowIcon />
          </Link>
        </div>

        <div className="grid gap-4 lg:grid-cols-2">
          {matches.map((match) => (
            <Link
              key={match.id}
              href={`/live/${match.id}`}
              className="group rounded-2xl border border-white/10 bg-[#111a2b] p-5 transition hover:border-emerald-400/30 hover:bg-[#131f32] sm:p-6"
            >
              <div className="flex flex-wrap items-center justify-between gap-3">
                <span className={`inline-flex items-center gap-2 rounded-full px-2.5 py-1 text-[10px] font-bold tracking-[0.12em] ${match.status === "LIVE" ? "bg-rose-500/10 text-rose-300" : "bg-amber-400/10 text-amber-300"}`}>
                  {match.status === "LIVE" && <span className="h-1.5 w-1.5 animate-pulse rounded-full bg-rose-400" />}
                  {match.status}
                </span>
                <span className="rounded-md border border-white/10 px-2.5 py-1 text-xs font-medium text-slate-400">{match.format}</span>
              </div>

              <div className="mt-5 flex items-center justify-between gap-3">
                <div>
                  <h3 className="text-lg font-bold text-white sm:text-xl">{match.home} <span className="font-medium text-slate-500">vs</span> {match.away}</h3>
                  <p className="mt-1.5 flex items-center gap-1.5 text-sm text-slate-400">
                    <svg aria-hidden="true" viewBox="0 0 20 20" fill="none" className="h-4 w-4 text-slate-500"><path d="M16 8.3c0 4.1-6 9-6 9s-6-4.9-6-9a6 6 0 1 1 12 0Z" stroke="currentColor" strokeWidth="1.5"/><circle cx="10" cy="8" r="2" stroke="currentColor" strokeWidth="1.5"/></svg>
                    {match.venue}
                  </p>
                </div>
                <span className="text-slate-500 transition group-hover:translate-x-1 group-hover:text-[#10B981]"><ArrowIcon /></span>
              </div>

              {match.score && (
                <div className="mt-5 flex items-baseline gap-2 border-t border-white/[0.07] pt-4">
                  <span className="text-2xl font-black tracking-tight text-white">{match.score}</span>
                  <span className="text-sm font-medium text-slate-400">({match.overs})</span>
                </div>
              )}
              {!match.score && <p className="mt-5 border-t border-white/[0.07] pt-4 text-sm font-medium text-slate-400">Match centre <span className="text-slate-600">·</span> View details</p>}
            </Link>
          ))}
        </div>
      </section>

      <section aria-labelledby="broadcast-themes-heading">
        <div className="mb-5 max-w-2xl">
          <p className="text-xs font-bold uppercase tracking-[0.18em] text-[#10B981]">Broadcast studio</p>
          <h2 id="broadcast-themes-heading" className="mt-2 text-2xl font-bold tracking-tight text-white sm:text-3xl">Broadcast Themes</h2>
          <p className="mt-2 text-sm leading-6 text-slate-400">Choose a graphics package when you create a match. Switch themes live any time from the Scorer Studio.</p>
        </div>
        <div className="grid gap-4 md:grid-cols-2 xl:grid-cols-3">
          {overlayThemes.map((theme) => (
            <article key={theme.id} className="overflow-hidden rounded-2xl border border-white/10 bg-[#111a2b]">
              <div className="relative flex h-36 items-end p-3" style={{ background: theme.preview.background }}>
                <div aria-hidden="true" className="absolute inset-x-3 bottom-4 flex h-12 items-center gap-2 border border-white/20 px-2 shadow-xl" style={{ background: theme.preview.background }}>
                  <span className="h-7 w-7 shrink-0 rounded-full border border-white/40" style={{ background: theme.preview.detail }} />
                  <span className="min-w-0 flex-1"><span className="block truncate text-[10px] font-black uppercase text-white">JAM · 2.3 OV</span><span className="mt-1 block h-1.5 w-4/5 rounded" style={{ background: theme.preview.detail }} /></span>
                  <strong className="text-xl font-black" style={{ color: theme.preview.accent }}>48-2</strong>
                  <span className="h-7 w-px bg-white/30" />
                  <span className="text-[9px] font-bold text-white">BATTER 22<span className="text-slate-300"> 14</span></span>
                </div>
                <span className="relative rounded-full border border-white/20 px-2.5 py-1 text-[10px] font-black uppercase tracking-wide text-white shadow" style={{ background: theme.preview.background }}>Theme {theme.number}</span>
              </div>
              <div className="p-4">
                <p className="text-[10px] font-black uppercase tracking-[0.14em]" style={{ color: theme.preview.accent }}>{theme.title}</p>
                <h3 className="mt-1 text-lg font-bold text-white">{theme.name}</h3>
                <p className="mt-2 min-h-12 text-sm leading-5 text-slate-400">{theme.description}</p>
                <Link href={`/matches/new?theme=${theme.id}`} className="mt-4 inline-flex min-h-10 w-full items-center justify-center rounded-lg border px-3 text-sm font-bold transition hover:bg-white/[0.05]" style={{ borderColor: `${theme.preview.accent}66`, color: theme.preview.accent }}>
                  Create with this theme <ArrowIcon />
                </Link>
              </div>
            </article>
          ))}
        </div>
      </section>

      <section className="overflow-hidden rounded-2xl border border-emerald-400/15 bg-gradient-to-r from-emerald-950/50 to-[#111a2b] p-5 sm:p-7">
        <div className="flex flex-col gap-6 sm:flex-row sm:items-center sm:justify-between">
          <div className="flex items-start gap-4">
            <div className="flex h-11 w-11 shrink-0 items-center justify-center rounded-xl bg-[#10B981]/10 text-[#10B981]">
              <svg aria-hidden="true" viewBox="0 0 24 24" fill="none" className="h-6 w-6"><rect x="3" y="5" width="18" height="14" rx="2" stroke="currentColor" strokeWidth="1.6"/><path d="m10 9 5 3-5 3V9Z" fill="currentColor"/><path d="M7 2v3m10-3v3" stroke="currentColor" strokeWidth="1.6" strokeLinecap="round"/></svg>
            </div>
            <div>
              <p className="text-xs font-bold uppercase tracking-[0.16em] text-[#10B981]">Broadcast ready</p>
              <h2 className="mt-1 text-lg font-bold text-white sm:text-xl">Your scoreboard. On the big screen.</h2>
              <p className="mt-2 max-w-2xl text-sm leading-6 text-slate-400">Every match gets a transparent overlay link, ready to add as an OBS Browser Source for your YouTube or Facebook Live stream.</p>
              <code className="mt-3 inline-block break-all rounded-md border border-white/10 bg-black/20 px-2.5 py-1.5 text-xs text-emerald-200">/overlay/demo-match-1</code>
            </div>
          </div>
          <Link
            href="/overlay/demo-match-1"
            className="inline-flex min-h-11 shrink-0 items-center justify-center gap-2 rounded-lg border border-emerald-400/30 bg-emerald-400/10 px-4 text-sm font-bold text-emerald-200 transition hover:border-emerald-300/60 hover:bg-emerald-400/15 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-emerald-300"
          >
            Preview OBS Overlay <ArrowIcon />
          </Link>
        </div>
      </section>
    </div>
  );
}
