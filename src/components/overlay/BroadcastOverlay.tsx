"use client";

import { useCallback, useEffect, useRef, useState } from "react";
import { createClient } from "@/lib/supabase/client";
import PlayerAvatar from "@/components/common/PlayerAvatar";
import type { OverlayThemeId } from "@/lib/overlayThemes";

type GraphicMode = "none" | "vs_card" | "team_a_squad" | "team_b_squad";
type GraphicEvent = "FOUR" | "SIX" | "WICKET";

interface OverlayTeamPlayer {
  id: string;
  full_name: string;
  jersey_number: number | null;
  avatar_url: string | null;
  playing_role: string | null;
  is_captain: boolean;
}

interface OverlayTeam {
  id: string;
  name: string;
  short_name: string | null;
  logo_url: string | null;
  players: OverlayTeamPlayer[];
}

interface OverlayMatch {
  id: string;
  team_a_id: string;
  team_b_id: string;
  team_a: Omit<OverlayTeam, "players">;
  team_b: Omit<OverlayTeam, "players">;
  venue: string | null;
  match_date: string | null;
  cricket_format: string;
  total_overs: number;
  balls_per_over: number | null;
  toss_winner_id: string | null;
  toss_decision: "bat" | "bowl" | null;
  rules_config: { match_title?: string | null; [key: string]: unknown } | null;
}

interface OverlayInnings {
  id: string;
  innings_number: number;
  batting_team_id: string;
  bowling_team_id: string;
  striker_id: string | null;
  non_striker_id: string | null;
  current_bowler_id: string | null;
  total_runs: number;
  wickets: number;
  legal_balls: number;
  target_runs: number | null;
}

interface OverlayBallEvent {
  id: string;
  ball_sequence: number;
  over_number: number;
  ball_in_over: number;
  striker_id: string;
  bowler_id: string;
  runs_off_bat: number;
  extra_runs: number;
  extra_type: string | null;
  is_legal_delivery: boolean;
  is_wicket: boolean;
  is_deleted: boolean;
}

interface OverlayConfig {
  id?: string;
  match_id: string;
  theme: string;
  show_score_bug: boolean;
  active_graphic: GraphicMode;
  test_event: GraphicEvent | null;
  test_event_ts: number | null;
  updated_at?: string;
}

interface OverlayState {
  match: OverlayMatch;
  innings: OverlayInnings | null;
  teamA: OverlayTeam;
  teamB: OverlayTeam;
  events: OverlayBallEvent[];
  config: OverlayConfig;
}

interface PlayerRelation {
  id: string;
  full_name: string;
  jersey_number: number | null;
  avatar_url: string | null;
  playing_role: string | null;
}

interface PlayerLink {
  team_id: string;
  player_id: string;
  is_captain?: boolean;
  is_playing_xi?: boolean;
  players: PlayerRelation | PlayerRelation[] | null;
}

interface OverlayGraphicState {
  event: GraphicEvent;
  id: number;
}

function nestedPlayer(value: PlayerLink["players"]): PlayerRelation | null {
  return Array.isArray(value) ? value[0] ?? null : value;
}

function buildTeam(base: Omit<OverlayTeam, "players">, rosterRows: PlayerLink[], matchRows: PlayerLink[]): OverlayTeam {
  const roster = rosterRows.filter((row) => row.team_id === base.id);
  const squad = matchRows.filter((row) => row.team_id === base.id);
  const squadByPlayer = new Map(squad.map((row) => [row.player_id, row]));
  const playerMap = new Map<string, OverlayTeamPlayer>();

  for (const row of roster) {
    const player = nestedPlayer(row.players);
    if (!player) continue;
    const squadRow = squadByPlayer.get(player.id);
    if (squad.length > 0 && !squadRow?.is_playing_xi) continue;
    playerMap.set(player.id, { ...player, is_captain: row.is_captain === true });
  }
  for (const row of squad) {
    if (!row.is_playing_xi) continue;
    const player = nestedPlayer(row.players);
    if (player && !playerMap.has(player.id)) playerMap.set(player.id, { ...player, is_captain: false });
  }

  const players = Array.from(playerMap.values()).sort((a, b) => {
    const aJersey = a.jersey_number ?? Number.MAX_SAFE_INTEGER;
    const bJersey = b.jersey_number ?? Number.MAX_SAFE_INTEGER;
    return aJersey - bJersey || a.full_name.localeCompare(b.full_name);
  });
  return { ...base, players };
}

function activeEvents(events: OverlayBallEvent[]) {
  return events.filter((event) => !event.is_deleted).sort((a, b) => a.ball_sequence - b.ball_sequence);
}

function overString(legalBalls: number, ballsPerOver: number) {
  return `${Math.floor(legalBalls / ballsPerOver)}.${legalBalls % ballsPerOver}`;
}

function shortName(team: OverlayTeam) {
  return team.short_name || team.name;
}

function triggerForEvent(event: OverlayBallEvent): GraphicEvent | null {
  if (event.is_wicket) return "WICKET";
  if (event.runs_off_bat === 4) return "FOUR";
  if (event.runs_off_bat === 6) return "SIX";
  return null;
}

export default function BroadcastOverlay({ matchId }: { matchId: string }) {
  const [data, setData] = useState<OverlayState | null>(null);
  const [graphic, setGraphic] = useState<OverlayGraphicState | null>(null);
  const seenBallEvents = useRef(new Set<string>());
  const initializedEvents = useRef(false);
  const lastTestEventTs = useRef<number | null>(null);
  const graphicTimer = useRef<ReturnType<typeof setTimeout> | null>(null);
  const graphicSequence = useRef(0);

  const triggerGraphic = useCallback((event: GraphicEvent, theme: string) => {
    graphicSequence.current += 1;
    setGraphic({ event, id: graphicSequence.current });
    if (theme === "royal_saffron" && typeof window !== "undefined") {
      window.dispatchEvent(new CustomEvent("jamcric:broadcast-event", { detail: { event } }));
    }
    if (graphicTimer.current) clearTimeout(graphicTimer.current);
    graphicTimer.current = setTimeout(() => setGraphic(null), 4_200);
  }, []);

  const refreshData = useCallback(async (allowEventTriggers = true) => {
    const supabase = createClient();
    const [{ data: matchData }, { data: inningsData }, { data: configData }] = await Promise.all([
      supabase.from("matches")
        .select("id, team_a_id, team_b_id, venue, match_date, cricket_format, total_overs, balls_per_over, toss_winner_id, toss_decision, rules_config, team_a:teams!team_a_id(id, name, short_name, logo_url), team_b:teams!team_b_id(id, name, short_name, logo_url)")
        .eq("id", matchId)
        .maybeSingle(),
      supabase.from("innings").select("*").eq("match_id", matchId).order("innings_number", { ascending: false }).limit(1).maybeSingle(),
      supabase.from("overlay_configs").select("*").eq("match_id", matchId).maybeSingle(),
    ]);
    if (!matchData) return;

    const match = matchData as unknown as OverlayMatch;
    const [{ data: rosterData }, { data: matchSquadData }, eventResult] = await Promise.all([
      supabase.from("team_players")
        .select("team_id, player_id, is_captain, players(id, full_name, jersey_number, avatar_url, playing_role)")
        .in("team_id", [match.team_a_id, match.team_b_id]),
      supabase.from("match_squads")
        .select("team_id, player_id, is_playing_xi, players(id, full_name, jersey_number, avatar_url, playing_role)")
        .eq("match_id", matchId),
      inningsData
        ? supabase.from("ball_events").select("*").eq("innings_id", inningsData.id).order("ball_sequence", { ascending: true })
        : Promise.resolve({ data: [] as OverlayBallEvent[] }),
    ]);

    const rosterRows = (rosterData ?? []) as unknown as PlayerLink[];
    const squadRows = (matchSquadData ?? []) as unknown as PlayerLink[];
    const teamA = buildTeam(match.team_a, rosterRows, squadRows);
    const teamB = buildTeam(match.team_b, rosterRows, squadRows);
    const events = (eventResult.data ?? []) as unknown as OverlayBallEvent[];
    const config = (configData ?? {
      match_id: matchId,
      theme: "broadcast_blue",
      show_score_bug: true,
      active_graphic: "none",
      test_event: null,
      test_event_ts: null,
    }) as OverlayConfig;

    if (!initializedEvents.current) {
      for (const event of events) seenBallEvents.current.add(event.id);
      initializedEvents.current = true;
    } else if (allowEventTriggers) {
      for (const event of events) {
        if (seenBallEvents.current.has(event.id)) continue;
        seenBallEvents.current.add(event.id);
        const trigger = triggerForEvent(event);
        if (trigger) triggerGraphic(trigger, config.theme);
      }
    }

    if (config.test_event && config.test_event_ts && config.test_event_ts !== lastTestEventTs.current) {
      lastTestEventTs.current = config.test_event_ts;
      if (allowEventTriggers) triggerGraphic(config.test_event, config.theme);
    }

    setData({ match, innings: inningsData as unknown as OverlayInnings | null, teamA, teamB, events, config });
  }, [matchId, triggerGraphic]);

  useEffect(() => {
    void refreshData(false);
    const supabase = createClient();
    const channel = supabase.channel(`jamcric-overlay-${matchId}`)
      .on("postgres_changes", { event: "*", schema: "public", table: "matches", filter: `id=eq.${matchId}` }, () => { void refreshData(); })
      .on("postgres_changes", { event: "*", schema: "public", table: "innings", filter: `match_id=eq.${matchId}` }, () => { void refreshData(); })
      .on("postgres_changes", { event: "*", schema: "public", table: "ball_events", filter: `match_id=eq.${matchId}` }, () => { void refreshData(); })
      .on("postgres_changes", { event: "*", schema: "public", table: "overlay_configs", filter: `match_id=eq.${matchId}` }, () => { void refreshData(); })
      .subscribe();
    const pollId = window.setInterval(() => void refreshData(), 2_000);

    return () => {
      window.clearInterval(pollId);
      if (graphicTimer.current) clearTimeout(graphicTimer.current);
      void supabase.removeChannel(channel);
    };
  }, [matchId, refreshData]);

  if (!data) return <main className="jamcric-overlay-canvas" aria-label="Transparent JamCric broadcast overlay" />;

  const { match, innings, teamA, teamB, config } = data;
  const events = innings ? activeEvents(data.events) : [];
  const ballsPerOver = Math.max(match.balls_per_over ?? 6, 1);
  const runs = innings ? events.reduce((sum, event) => sum + event.runs_off_bat + event.extra_runs, 0) : 0;
  const wickets = events.filter((event) => event.is_wicket).length;
  const legalBalls = events.filter((event) => event.is_legal_delivery).length;
  const battingTeam = innings?.batting_team_id === teamA.id ? teamA : teamB;
  const bowlingTeam = innings?.bowling_team_id === teamB.id ? teamB : teamA;
  const striker = battingTeam.players.find((player) => player.id === innings?.striker_id);
  const nonStriker = battingTeam.players.find((player) => player.id === innings?.non_striker_id);
  const bowler = bowlingTeam.players.find((player) => player.id === innings?.current_bowler_id);
  const target = innings?.target_runs ?? null;
  const ballsRemaining = Math.max(match.total_overs * ballsPerOver - legalBalls, 0);
  const runsNeeded = target === null ? null : Math.max(target - runs, 0);
  const currentOver = Math.floor(legalBalls / ballsPerOver) + 1;
  const overEvents = events.filter((event) => event.over_number === currentOver);
  const bowlerEvents = events.filter((event) => bowler && event.bowler_id === bowler.id);
  const bowlerRuns = bowlerEvents.reduce((sum, event) => sum + event.runs_off_bat + ((event.extra_type === "wide" || event.extra_type === "no_ball") ? event.extra_runs : 0), 0);
  const bowlerWickets = bowlerEvents.filter((event) => event.is_wicket).length;
  const bowlerOvers = overString(bowlerEvents.filter((event) => event.is_legal_delivery).length, ballsPerOver);
  const tossWinner = match.toss_winner_id === teamA.id ? teamA : match.toss_winner_id === teamB.id ? teamB : null;
  const tossSummary = tossWinner ? `${shortName(tossWinner)} won the toss & chose to ${match.toss_decision === "bat" ? "bat" : "bowl"}` : "Toss details not set";
  const matchTitle = match.rules_config?.match_title || match.venue || "JamCric Live Cricket";
  const displaySquad = config.active_graphic === "team_a_squad" ? teamA : config.active_graphic === "team_b_squad" ? teamB : null;
  const themeId: OverlayThemeId = config.theme === "modern_carbon" || config.theme === "royal_saffron" ? config.theme : "broadcast_blue";

  if (themeId === "royal_saffron") {
    return <RoyalSaffronOverlay match={match} innings={innings} teamA={teamA} teamB={teamB} battingTeam={battingTeam} bowlingTeam={bowlingTeam} striker={striker} nonStriker={nonStriker} bowler={bowler} runs={runs} wickets={wickets} legalBalls={legalBalls} ballsPerOver={ballsPerOver} overEvents={overEvents} allEvents={events} target={target} runsNeeded={runsNeeded} ballsRemaining={ballsRemaining} crr={legalBalls ? (runs * ballsPerOver / legalBalls).toFixed(2) : "0.00"} tossSummary={tossSummary} bowlerRuns={bowlerRuns} bowlerWickets={bowlerWickets} bowlerOvers={bowlerOvers} matchTitle={matchTitle} activeGraphic={config.active_graphic} showScoreBug={config.show_score_bug} graphic={graphic} />;
  }

  return (
    <main className={`jamcric-overlay-canvas${themeId === "modern_carbon" ? " theme-modern-carbon" : " theme-broadcast-blue"}`} aria-label="JamCric broadcast graphics">
      {config.active_graphic === "vs_card" && <VsMatchCard match={match} teamA={teamA} teamB={teamB} matchTitle={matchTitle} />}
      {displaySquad && <TeamSquadGraphic team={displaySquad} matchTitle={matchTitle} tossSummary={tossSummary} />}
      {config.active_graphic === "none" && config.show_score_bug !== false && <ScoreBug innings={innings} teamA={teamA} teamB={teamB} striker={striker} nonStriker={nonStriker} bowler={bowler} runs={runs} wickets={wickets} legalBalls={legalBalls} ballsPerOver={ballsPerOver} events={overEvents} allEvents={events} target={target} runsNeeded={runsNeeded} ballsRemaining={ballsRemaining} tossSummary={tossSummary} bowlerRuns={bowlerRuns} bowlerWickets={bowlerWickets} bowlerOvers={bowlerOvers} />}
      {graphic && <BroadcastEventGraphic key={graphic.id} event={graphic.event} theme={themeId} />}
    </main>
  );
}

function RoyalSaffronOverlay({ match, innings, teamA, teamB, battingTeam, bowlingTeam, striker, nonStriker, bowler, runs, wickets, legalBalls, ballsPerOver, overEvents, allEvents, target, runsNeeded, ballsRemaining, crr, tossSummary, bowlerRuns, bowlerWickets, bowlerOvers, matchTitle, activeGraphic, showScoreBug, graphic }: {
  match: OverlayMatch;
  innings: OverlayInnings | null;
  teamA: OverlayTeam;
  teamB: OverlayTeam;
  battingTeam: OverlayTeam;
  bowlingTeam: OverlayTeam;
  striker: OverlayTeamPlayer | undefined;
  nonStriker: OverlayTeamPlayer | undefined;
  bowler: OverlayTeamPlayer | undefined;
  runs: number;
  wickets: number;
  legalBalls: number;
  ballsPerOver: number;
  overEvents: OverlayBallEvent[];
  allEvents: OverlayBallEvent[];
  target: number | null;
  runsNeeded: number | null;
  ballsRemaining: number;
  crr: string;
  tossSummary: string;
  bowlerRuns: number;
  bowlerWickets: number;
  bowlerOvers: string;
  matchTitle: string;
  activeGraphic: GraphicMode;
  showScoreBug: boolean;
  graphic: OverlayGraphicState | null;
}) {
  const selectedSquad = activeGraphic === "team_a_squad" ? teamA : activeGraphic === "team_b_squad" ? teamB : null;
  const strikerStats = striker ? battingRuns(allEvents, striker.id) : { runs: 0, balls: 0 };
  const nonStrikerStats = nonStriker ? battingRuns(allEvents, nonStriker.id) : { runs: 0, balls: 0 };
  const thisOver = Array.from({ length: 6 }, (_, index) => overEvents[index]);
  const showScore = activeGraphic === "none" && showScoreBug !== false;

  return <main className="bc-root" aria-label="JamCric Royal Blue and Saffron broadcast overlay"><div className="bc-stage" data-bc-match={match.id}>
    {activeGraphic === "vs_card" && <BcMatchupCard match={match} teamA={teamA} teamB={teamB} matchTitle={matchTitle} />}
    {selectedSquad && <BcSquadCard team={selectedSquad} matchTitle={matchTitle} tossSummary={tossSummary} />}
    {showScore && <>
      <section className="bc-scorebug" aria-label="Live score bug">
        <section className="bc-team-score"><TeamMark team={battingTeam}/><div><strong>{shortName(battingTeam)}</strong><small>OVERS {overString(legalBalls, ballsPerOver)} · P{innings?.innings_number ?? 1}</small></div><b className="bc-score-numbers">{runs}-{wickets}</b></section>
        <section className="bc-batters"><div className="bc-rolling-score">{overString(legalBalls, ballsPerOver)} <span>OVERS · CRR {crr}</span></div><div className="bc-batter-line"><em>{striker ? "▶" : ""}</em><strong>{striker?.full_name ?? "—"}</strong><b>{strikerStats.runs} <i>{strikerStats.balls}</i></b></div><div className="bc-batter-line"><em /><strong>{nonStriker?.full_name ?? "—"}</strong><b>{nonStrikerStats.runs} <i>{nonStrikerStats.balls}</i></b></div></section>
        <section className="bc-context"><div><span className="bc-context-label">{target === null ? "TOSS" : `TARGET ${target}`}</span><strong>{target === null ? tossSummary.replace(/ won the toss.*$/i, "") : `NEED ${runsNeeded} OFF ${ballsRemaining}`}</strong><small>{shortName(bowlingTeam)} · CRR {crr}</small></div><TeamMark team={bowlingTeam} small/></section>
        <section className="bc-bowler"><div className="bc-bowler-head"><strong>{bowler?.full_name.split(" ").slice(-1)[0] ?? "Bowler"}</strong><b>{bowlerWickets}-{bowlerRuns} · {bowlerOvers}</b></div><div className="bc-over-track">{thisOver.map((event, index) => <span key={event?.id ?? index} className={!event ? "empty" : event.is_wicket ? "wicket" : event.runs_off_bat >= 4 ? "boundary" : ""}>{event ? ballText(event) : ""}</span>)}</div></section>
      </section>
      {target !== null && <div className="bc-target-bar">TARGET {target}　·　NEED {runsNeeded} RUNS OFF {ballsRemaining} BALLS</div>}
      <div className="bc-lower-third">{matchTitle}　·　{match.venue || "LIVE CRICKET"}　·　{match.cricket_format.toUpperCase()} {match.total_overs} OVERS</div>
    </>}
    {graphic && <div key={graphic.id} className={`bc-event event-${graphic.event.toLowerCase()}`}><strong>{graphic.event === "FOUR" ? "4" : graphic.event === "SIX" ? "6" : "WICKET"}</strong><span className="bc-event-caption">{graphic.event === "FOUR" ? "BOUNDARY FOUR" : graphic.event === "SIX" ? "MAXIMUM SIX" : "WICKET FALLS"}</span></div>}
  </div></main>;
}

function BcSquadCard({ team, matchTitle, tossSummary }: { team: OverlayTeam; matchTitle: string; tossSummary: string }) {
  const captain = team.players.find((player) => player.is_captain);
  const battingOrder = [...team.players].sort((a, b) => (a.jersey_number ?? Number.MAX_SAFE_INTEGER) - (b.jersey_number ?? Number.MAX_SAFE_INTEGER));
  return <section className="bc-graphic-card bc-squad-card"><aside className="bc-squad-spotlight"><PlayerAvatar src={captain?.avatar_url} name={captain?.full_name ?? "Team captain"} className="broadcast-avatar"/><b>♛ CAPTAIN</b><h2>{captain?.full_name ?? team.name}</h2><span>{roleLabel(captain?.playing_role ?? null)}</span></aside><div className="bc-squad-roster"><header className="bc-squad-title"><TeamMark team={team}/>{team.name}<small>{matchTitle}</small></header>{battingOrder.slice(0, 11).map((player, index) => <article className="bc-squad-player" key={player.id}><small>#{String(index + 1).padStart(2, "0")}</small><PlayerAvatar src={player.avatar_url} name={player.full_name} className="broadcast-avatar"/><span>{player.full_name}<br/><em>{roleLabel(player.playing_role)}</em></span></article>)}<footer className="bc-matchup-venue">{tossSummary.toUpperCase()}</footer></div></section>;
}

function BcMatchupCard({ match, teamA, teamB, matchTitle }: { match: OverlayMatch; teamA: OverlayTeam; teamB: OverlayTeam; matchTitle: string }) {
  const captainA = teamA.players.find((player) => player.is_captain);
  const captainB = teamB.players.find((player) => player.is_captain);
  return <section className="bc-graphic-card bc-matchup"><div className="bc-matchup-team"><TeamMark team={teamA}/><PlayerAvatar src={captainA?.avatar_url} name={captainA?.full_name ?? `${teamA.name} captain`} className="broadcast-avatar"/><strong>{teamA.name}</strong></div><b className="bc-versus">VS</b><div className="bc-matchup-team"><TeamMark team={teamB}/><PlayerAvatar src={captainB?.avatar_url} name={captainB?.full_name ?? `${teamB.name} captain`} className="broadcast-avatar"/><strong>{teamB.name}</strong></div><footer className="bc-matchup-venue">{matchTitle} · LIVE FROM {match.venue || "THE GROUND"} · {match.cricket_format}</footer></section>;
}

function ScoreBug({ innings, teamA, teamB, striker, nonStriker, bowler, runs, wickets, legalBalls, ballsPerOver, events, allEvents, target, runsNeeded, ballsRemaining, tossSummary, bowlerRuns, bowlerWickets, bowlerOvers }: {
  innings: OverlayInnings | null;
  teamA: OverlayTeam;
  teamB: OverlayTeam;
  striker: OverlayTeamPlayer | undefined;
  nonStriker: OverlayTeamPlayer | undefined;
  bowler: OverlayTeamPlayer | undefined;
  runs: number;
  wickets: number;
  legalBalls: number;
  ballsPerOver: number;
  events: OverlayBallEvent[];
  allEvents: OverlayBallEvent[];
  target: number | null;
  runsNeeded: number | null;
  ballsRemaining: number;
  tossSummary: string;
  bowlerRuns: number;
  bowlerWickets: number;
  bowlerOvers: string;
}) {
  const battingTeam = innings?.batting_team_id === teamA.id ? teamA : teamB;
  const bowlingTeam = innings?.bowling_team_id === teamB.id ? teamB : teamA;
  const overSlots = Array.from({ length: 6 }, (_, index) => events[index]);
  const strikerRuns = innings && striker ? battingRuns(allEvents, striker.id) : { runs: 0, balls: 0 };
  const nonStrikerRuns = innings && nonStriker ? battingRuns(allEvents, nonStriker.id) : { runs: 0, balls: 0 };

  return (
    <section className="jamcric-score-bug" aria-label="Live cricket score">
      <div className="bug-score-side">
        <TeamMark team={battingTeam} />
        <div className="bug-team-meta"><strong>{shortName(battingTeam)}</strong><span>{overString(legalBalls, ballsPerOver)} OVR <i>P{innings?.innings_number ?? 1}</i></span></div>
        <strong className="bug-total">{runs}-{wickets}</strong>
      </div>
      <div className="bug-batters">
        <div className="bug-batter"><span className="bug-strike">{striker ? "▶" : " "}</span><strong>{striker?.full_name ?? "—"}</strong><span className="bug-batter-figures">{strikerRuns.runs}<small>{strikerRuns.balls}</small></span></div>
        <div className="bug-batter"><span className="bug-strike"/><strong>{nonStriker?.full_name ?? "—"}</strong><span className="bug-batter-figures">{nonStrikerRuns.runs}<small>{nonStrikerRuns.balls}</small></span></div>
      </div>
      <div className="bug-center-pill">
        <div className="bug-context"><span>{target !== null ? `TARGET ${target}` : "TOSS"}</span><strong>{target !== null ? `NEED ${runsNeeded} OFF ${ballsRemaining}` : tossSummary.replace(/ won the toss.*$/i, "")}</strong></div>
        <span className="bug-versus">v {shortName(bowlingTeam)}</span>
        <TeamMark team={bowlingTeam} small />
      </div>
      <div className="bug-bowler">
        <div className="bug-bowler-info"><strong>{bowler ? bowler.full_name.split(" ").slice(-1)[0] : "Bowler"}</strong><span><b>{bowlerWickets}-{bowlerRuns}</b><small>{bowlerOvers}</small></span></div>
        <div className="bug-balls">{overSlots.map((event, index) => <span key={event?.id ?? index} className={event ? event.is_wicket ? "ball-wicket" : event.runs_off_bat === 4 ? "ball-four" : event.runs_off_bat === 6 ? "ball-six" : event.extra_type ? "ball-extra" : "" : "ball-empty"}>{event ? ballText(event) : ""}</span>)}</div>
      </div>
    </section>
  );
}

function TeamMark({ team, small = false }: { team: OverlayTeam; small?: boolean }) {
  return <span className={`bug-crest-wrap ${small ? "bug-crest-small" : ""}`}>{team.logo_url ? (
    // eslint-disable-next-line @next/next/no-img-element
    <img className={`bug-logo ${small ? "bug-logo-small" : ""}`} src={team.logo_url} alt="" />
  ) : <span className={`bug-logo bug-logo-fallback ${small ? "bug-logo-small" : ""}`}>{shortName(team).slice(0, 4).toUpperCase()}</span>}<i aria-hidden="true" /></span>;
}

function ballText(event: OverlayBallEvent) {
  if (event.is_wicket) return "W";
  if (event.extra_type === "wide") return "WD";
  if (event.extra_type === "no_ball") return "NB";
  if (event.extra_type === "bye") return `B${event.extra_runs}`;
  if (event.extra_type === "leg_bye") return `LB${event.extra_runs}`;
  return String(event.runs_off_bat);
}

function battingRuns(events: OverlayBallEvent[], playerId: string) {
  const balls = eventsFromInnings(events, playerId);
  return { runs: balls.reduce((total, event) => total + event.runs_off_bat, 0), balls: balls.filter((event) => event.extra_type !== "wide").length };
}

function eventsFromInnings(events: OverlayBallEvent[], playerId: string) {
  return activeEvents(events).filter((event) => event.striker_id === playerId);
}

function roleLabel(role: string | null) {
  if (!role) return "PLAYER";
  if (role.toLowerCase().includes("keeper")) return "KEEPER";
  if (role.toLowerCase().includes("all")) return "ALL-ROUNDER";
  return role.toUpperCase();
}

function TeamSquadGraphic({ team, matchTitle, tossSummary }: { team: OverlayTeam; matchTitle: string; tossSummary: string }) {
  const captain = team.players.find((player) => player.is_captain);
  return (
    <section className="broadcast-fullscreen squad-graphic">
      <div className="squad-left">
        <header className="squad-header"><TeamMark team={team} /><div><span>JAMCRIC · MATCH SQUAD</span><h1>{team.name}</h1><p>{matchTitle}</p></div></header>
        <div className="squad-player-grid">{team.players.slice(0, 11).map((player, index) => <article key={player.id} className="squad-player-card"><span className="bat-order">AT {index + 1}</span><PlayerAvatar src={player.avatar_url} name={player.full_name} className="broadcast-avatar"/><div><strong>{player.full_name}</strong><span>{roleLabel(player.playing_role)}</span></div></article>)}</div>
      </div>
      <aside className="squad-captain">{captain ? <><div className="captain-portrait"><PlayerAvatar src={captain.avatar_url} name={captain.full_name} className="broadcast-avatar broadcast-avatar-large"/><span className="captain-medal">C</span><span className="captain-order">AT {Math.max(1, team.players.findIndex((player) => player.id === captain.id) + 1)}</span></div><p>TEAM CAPTAIN</p><h2>{captain.full_name}</h2><span>{roleLabel(captain.playing_role)}</span></> : <><div className="captain-portrait"><PlayerAvatar name="Team player" className="broadcast-avatar broadcast-avatar-large"/></div><p>TEAM SQUAD</p><h2>{team.name}</h2></>}</aside>
      <div className="squad-toss-banner">{tossSummary.toUpperCase()}</div>
    </section>
  );
}

function VsMatchCard({ match, teamA, teamB, matchTitle }: { match: OverlayMatch; teamA: OverlayTeam; teamB: OverlayTeam; matchTitle: string }) {
  const captainA = teamA.players.find((player) => player.is_captain);
  const captainB = teamB.players.find((player) => player.is_captain);
  return <section className="broadcast-fullscreen vs-screen"><div className="vs-card"><div className="vs-format">{matchTitle} <span>·</span> {match.cricket_format.toUpperCase()}</div><div className="vs-teams"><div className="vs-team"><TeamMark team={teamA}/><PlayerAvatar src={captainA?.avatar_url} name={captainA?.full_name ?? `${teamA.name} captain`} className="broadcast-avatar"/><div className="angled-name angled-left">{teamA.name}</div></div><div className="vs-emblem">VS</div><div className="vs-team"><TeamMark team={teamB}/><PlayerAvatar src={captainB?.avatar_url} name={captainB?.full_name ?? `${teamB.name} captain`} className="broadcast-avatar"/><div className="angled-name angled-right">{teamB.name}</div></div></div><div className="vs-venue">LIVE FROM {match.venue || "THE GROUND"}</div></div></section>;
}

function BroadcastEventGraphic({ event, theme }: { event: GraphicEvent; theme: OverlayThemeId }) {
  if (theme === "royal_saffron") {
    const title = event === "FOUR" ? "4" : event === "SIX" ? "6" : "WICKET";
    return <div className={`bc-event event-${event.toLowerCase()}`}><strong>{title}</strong></div>;
  }
  if (theme === "modern_carbon") {
    const title = event === "FOUR" ? "4" : event === "SIX" ? "6" : "WICKET";
    const phrase = event === "FOUR" ? "BOUNDARY FOUR" : event === "SIX" ? "MAXIMUM SIX" : "WICKET FALLS";
    return <div className={`carbon-event carbon-event-${event.toLowerCase()}`}><div className="carbon-slash carbon-slash-left"/><div className="carbon-slash carbon-slash-right"/><div className="carbon-prism"/><div className="carbon-event-title">{title}</div><div className="carbon-event-ticker"><span>{phrase}　　{phrase}　　{phrase}　　{phrase}　　{phrase}</span></div></div>;
  }
  const title = event === "FOUR" ? "4" : event === "SIX" ? "6" : "WICKET";
  return <><div className={`broadcast-burst burst-${event.toLowerCase()}`}><div className="burst-title">{title}</div></div><div className={`broadcast-event-ticker ticker-${event.toLowerCase()}`}><div>{Array.from({ length: 8 }, (_, index) => <span key={index}>{event}　</span>)}</div></div></>;
}
