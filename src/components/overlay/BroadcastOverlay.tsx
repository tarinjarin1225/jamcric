"use client";

import { useCallback, useEffect, useRef, useState } from "react";
import { createPublicClient } from "@/lib/supabase/public";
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
  result_summary?: string | null;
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
  is_completed?: boolean;
}

interface OverlayBallEvent {
  id: string;
  innings_id: string;
  ball_sequence: number;
  over_number: number;
  ball_in_over: number;
  striker_id: string;
  non_striker_id: string;
  bowler_id: string;
  runs_off_bat: number;
  extra_runs: number;
  extra_type: string | null;
  is_legal_delivery: boolean;
  is_wicket: boolean;
  dismissal_type: string | null;
  dismissed_player_id: string | null;
  fielder_id: string | null;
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
  speed_kph?: number | null;
  speed_event_ts?: number | null;
  graphic_request?: string | null;
  graphic_request_ts?: number | null;
  show_career_runs?: boolean;
  show_career_wickets?: boolean;
}

interface OverlayState {
  match: OverlayMatch;
  innings: OverlayInnings | null;
  teamA: OverlayTeam;
  teamB: OverlayTeam;
  events: OverlayBallEvent[];
  summaryInnings: Array<{ innings: OverlayInnings; events: OverlayBallEvent[] }>;
  config: OverlayConfig;
  careerRuns: Record<string, number>;
  careerWickets: Record<string, number>;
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
  phase: "is-entering" | "is-live" | "is-exiting";
}

interface LowerThirdData {
  id: number;
  phase: "is-entering" | "is-live" | "is-exiting";
  heading: string;
  name: string;
  photo: string | null;
  primary: string;
  stats: Array<{ label: string; value: string }>;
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

function battingTeamPlayer(playerId: string, teamA: OverlayTeam, teamB: OverlayTeam) {
  return [...teamA.players, ...teamB.players].find((player) => player.id === playerId);
}

function triggerForEvent(event: OverlayBallEvent): GraphicEvent | null {
  if (event.is_wicket) return "WICKET";
  if (event.runs_off_bat === 4) return "FOUR";
  if (event.runs_off_bat === 6) return "SIX";
  return null;
}

export default function BroadcastOverlay({ matchId, themeOverride }: { matchId: string; themeOverride?: string }) {
  const [data, setData] = useState<OverlayState | null>(null);
  const [graphic, setGraphic] = useState<OverlayGraphicState | null>(null);
  const [lowerThird, setLowerThird] = useState<LowerThirdData | null>(null);
  const [speedVisible, setSpeedVisible] = useState(false);
  const [statGraphic, setStatGraphic] = useState<string | null>(null);
  const speedTimer = useRef<ReturnType<typeof setTimeout> | null>(null);
  const lastSpeedTs = useRef<number | null>(null);
  const lastGraphicTs = useRef<number | null>(null);
  const statGraphicTimer = useRef<ReturnType<typeof setTimeout> | null>(null);
  const [introPhase, setIntroPhase] = useState<"teams" | "toss" | "done">("teams");
  const seenBallEvents = useRef(new Set<string>());
  const initializedEvents = useRef(false);
  const lastTestEventTs = useRef<number | null>(null);
  const graphicTimer = useRef<ReturnType<typeof setTimeout> | null>(null);
  const graphicPhaseTimer = useRef<ReturnType<typeof setTimeout> | null>(null);
  const lowerThirdTimer = useRef<ReturnType<typeof setTimeout> | null>(null);
  const lowerThirdExitTimer = useRef<ReturnType<typeof setTimeout> | null>(null);
  const lowerThirdSequence = useRef(0);
  const seenPartnershipMilestones = useRef(new Set<string>());
  const previousInningsStatus = useRef<{
    id: string;
    number: number;
    completed: boolean;
    battingTeamId: string;
    runs: number;
    wickets: number;
    legalBalls: number;
  } | null>(null);
  const graphicSequence = useRef(0);
  const careerCache = useRef<{ key: string; runs: Record<string, number>; wickets: Record<string, number> }>({ key: "", runs: {}, wickets: {} });

  const triggerGraphic = useCallback((event: GraphicEvent, theme: string) => {
    if (graphicTimer.current) clearTimeout(graphicTimer.current);
    if (graphicPhaseTimer.current) clearTimeout(graphicPhaseTimer.current);
    graphicSequence.current += 1;
    const id = graphicSequence.current;
    setGraphic({ event, id, phase: "is-entering" });
    graphicPhaseTimer.current = setTimeout(() => {
      setGraphic((current) => current?.id === id ? { ...current, phase: "is-live" } : current);
    }, 900);
    if (theme === "royal_saffron" && typeof window !== "undefined") {
      window.dispatchEvent(new CustomEvent("jamcric:broadcast-event", { detail: { event } }));
    }
    graphicTimer.current = setTimeout(() => {
      setGraphic((current) => current?.id === id ? { ...current, phase: "is-exiting" } : current);
      graphicTimer.current = setTimeout(() => {
        setGraphic((current) => current?.id === id ? null : current);
      }, 620);
    }, 3_550);
  }, []);

  const triggerLowerThird = useCallback((summary: Omit<LowerThirdData, "id" | "phase">) => {
    if (lowerThirdTimer.current) clearTimeout(lowerThirdTimer.current);
    if (lowerThirdExitTimer.current) clearTimeout(lowerThirdExitTimer.current);
    lowerThirdSequence.current += 1;
    const id = lowerThirdSequence.current;
    setLowerThird({ ...summary, id, phase: "is-entering" });
    window.setTimeout(() => {
      setLowerThird((current) => current?.id === id ? { ...current, phase: "is-live" } : current);
    }, 680);
    lowerThirdTimer.current = setTimeout(() => {
      setLowerThird((current) => current?.id === id ? { ...current, phase: "is-exiting" } : current);
      lowerThirdExitTimer.current = setTimeout(() => {
        setLowerThird((current) => current?.id === id ? null : current);
      }, 480);
    }, 6_000);
  }, []);

  const refreshData = useCallback(async (allowEventTriggers = true) => {
    const supabase = createPublicClient();
    const [{ data: matchData }, { data: inningsRowsData }, { data: configData }] = await Promise.all([
      supabase.from("matches")
        .select("id, team_a_id, team_b_id, venue, match_date, cricket_format, total_overs, balls_per_over, toss_winner_id, toss_decision, rules_config, result_summary, team_a:teams!team_a_id(id, name, short_name, logo_url), team_b:teams!team_b_id(id, name, short_name, logo_url)")
        .eq("id", matchId)
        .maybeSingle(),
      supabase.from("innings").select("*").eq("match_id", matchId).order("innings_number", { ascending: true }),
      supabase.from("overlay_configs").select("*").eq("match_id", matchId).maybeSingle(),
    ]);
    if (!matchData) return;

    const match = matchData as unknown as OverlayMatch;
    const inningsRows = (inningsRowsData ?? []) as unknown as OverlayInnings[];
    const inningsData = inningsRows.at(-1) ?? null;
    const [{ data: rosterData }, { data: matchSquadData }, eventResult] = await Promise.all([
      supabase.from("team_players")
        .select("team_id, player_id, is_captain, players(id, full_name, jersey_number, avatar_url, playing_role)")
        .in("team_id", [match.team_a_id, match.team_b_id]),
      supabase.from("match_squads")
        .select("team_id, player_id, is_playing_xi, players(id, full_name, jersey_number, avatar_url, playing_role)")
        .eq("match_id", matchId),
      inningsRows.length
        ? supabase.from("ball_events").select("*").in("innings_id", inningsRows.map((row) => row.id)).order("ball_sequence", { ascending: true })
        : Promise.resolve({ data: [] as OverlayBallEvent[] }),
    ]);

    const rosterRows = (rosterData ?? []) as unknown as PlayerLink[];
    const squadRows = (matchSquadData ?? []) as unknown as PlayerLink[];
    const teamA = buildTeam(match.team_a, rosterRows, squadRows);
    const teamB = buildTeam(match.team_b, rosterRows, squadRows);
    const allInningsEvents = (eventResult.data ?? []) as unknown as OverlayBallEvent[];
    const summaryInnings = inningsRows.map((row) => ({ innings: row, events: allInningsEvents.filter((event) => event.innings_id === row.id) }));
    const events = inningsData ? summaryInnings.find((row) => row.innings.id === inningsData.id)?.events ?? [] : [];
    const activeBallEvents = activeEvents(events);
    const config = (configData ?? {
      match_id: matchId,
      theme: "broadcast_blue",
      show_score_bug: true,
      active_graphic: "none",
      test_event: null,
      test_event_ts: null,
      show_career_runs: false,
      show_career_wickets: false,
    }) as OverlayConfig;

    let careerRuns = { ...careerCache.current.runs };
    let careerWickets = { ...careerCache.current.wickets };
    const currentPlayerIds = Array.from(new Set([inningsData?.striker_id, inningsData?.non_striker_id, inningsData?.current_bowler_id].filter((id): id is string => Boolean(id))));
    const careerKey = currentPlayerIds.sort().join(",");
    if ((config.show_career_runs || config.show_career_wickets) && currentPlayerIds.length && careerCache.current.key !== careerKey) {
      const idList = currentPlayerIds.join(",");
      const careerEvents: Array<{ striker_id: string | null; bowler_id: string | null; runs_off_bat: number; extra_runs: number; extra_type: string | null; is_wicket: boolean; dismissal_type: string | null; is_deleted: boolean }> = [];
      for (let from = 0; ; from += 1000) {
        const { data: page } = await supabase.from("ball_events")
          .select("striker_id, bowler_id, runs_off_bat, extra_runs, extra_type, is_wicket, dismissal_type, is_deleted")
          .or(`striker_id.in.(${idList}),bowler_id.in.(${idList})`)
          .neq("match_id", matchId)
          .range(from, from + 999);
        const rows = page ?? [];
        careerEvents.push(...rows);
        if (rows.length < 1000) break;
      }
      careerRuns = {};
      careerWickets = {};
      for (const event of careerEvents) {
        if (event.is_deleted) continue;
        if (event.striker_id) careerRuns[event.striker_id] = (careerRuns[event.striker_id] ?? 0) + event.runs_off_bat;
        if (event.bowler_id && event.is_wicket && !["run_out", "retired_hurt", "retired_out"].includes(event.dismissal_type ?? "")) careerWickets[event.bowler_id] = (careerWickets[event.bowler_id] ?? 0) + 1;
      }
      careerCache.current = { key: careerKey, runs: careerRuns, wickets: careerWickets };
    }
    careerRuns = { ...careerCache.current.runs };
    careerWickets = { ...careerCache.current.wickets };
    for (const event of allInningsEvents) {
      if (event.is_deleted) continue;
      if (currentPlayerIds.includes(event.striker_id)) careerRuns[event.striker_id] = (careerRuns[event.striker_id] ?? 0) + event.runs_off_bat;
      if (currentPlayerIds.includes(event.bowler_id) && event.is_wicket && !["run_out", "retired_hurt", "retired_out"].includes(event.dismissal_type ?? "")) careerWickets[event.bowler_id] = (careerWickets[event.bowler_id] ?? 0) + 1;
    }

    if (!initializedEvents.current) {
      for (const event of events) seenBallEvents.current.add(event.id);
      initializedEvents.current = true;
    } else if (allowEventTriggers) {
      const newEvents = activeBallEvents.filter((event) => !seenBallEvents.current.has(event.id));
      for (const event of events) seenBallEvents.current.add(event.id);
      for (const event of newEvents) {
        const trigger = triggerForEvent(event);
        if (trigger) triggerGraphic(trigger, config.theme);
        if (config.theme === "royal_saffron" && (event.runs_off_bat === 4 || event.runs_off_bat === 6)) {
          if (statGraphicTimer.current) clearTimeout(statGraphicTimer.current);
          // activeBallEvents.slice(0, activeBallEvents.findIndex((ball) => ball.id === event.id) + 1);
          const matchBalls = activeEvents(allInningsEvents);
          setStatGraphic(`FOURS ${matchBalls.filter((ball) => ball.runs_off_bat === 4).length} | SIXES ${matchBalls.filter((ball) => ball.runs_off_bat === 6).length}`);
          statGraphicTimer.current = setTimeout(() => setStatGraphic(null), 3_500);
        }

        if (config.theme !== "royal_saffron" || !inningsData) continue;
        const battingNow = event.dismissed_player_id || event.striker_id;
        if (event.is_wicket) {
          const dismissed = [...teamA.players, ...teamB.players].find((player) => player.id === battingNow);
          const stats = battingRuns(activeBallEvents, battingNow);
          const faced = activeBallEvents.filter((ball) => ball.striker_id === battingNow && ball.extra_type !== "wide");
          const fours = faced.filter((ball) => ball.runs_off_bat === 4).length;
          const sixes = faced.filter((ball) => ball.runs_off_bat === 6).length;
          const strikeRate = stats.balls ? ((stats.runs / stats.balls) * 100).toFixed(1) : "0.0";
          const bowlerName = [...teamA.players, ...teamB.players].find((player) => player.id === event.bowler_id)?.full_name.split(" ").slice(-1)[0] ?? "";
          const fielderName = [...teamA.players, ...teamB.players].find((player) => player.id === event.fielder_id)?.full_name.split(" ").slice(-1)[0] ?? "";
          const dismissalLine = event.dismissal_type === "caught" ? `c ${fielderName || "FIELDER"} b ${bowlerName}` : event.dismissal_type === "run_out" ? `run out (${fielderName || "FIELDER"})` : `${event.dismissal_type?.replaceAll("_", " ") ?? "out"} b ${bowlerName}`;
          triggerLowerThird({
            heading: "WICKET · INNINGS SUMMARY",
            name: dismissed?.full_name ?? "Dismissed batter",
            photo: dismissed?.avatar_url ?? null,
            primary: `${stats.runs} (${stats.balls} balls)`,
            stats: [{ label: dismissalLine, value: "" }, { label: "4s / 6s", value: `${fours} / ${sixes}` }, { label: "STRIKE RATE", value: strikeRate }],
          });
          continue;
        } else if (event.is_legal_delivery) {
          const throughEvent = activeBallEvents.slice(0, activeBallEvents.findIndex((ball) => ball.id === event.id) + 1);
          const legalThroughEvent = throughEvent.filter((ball) => ball.is_legal_delivery).length;
          const player = [...teamA.players, ...teamB.players].find((entry) => entry.id === event.bowler_id);

          if (legalThroughEvent > 0 && legalThroughEvent % Math.max(match.balls_per_over ?? 6, 1) === 0) {
            const spell = throughEvent.filter((ball) => ball.bowler_id === event.bowler_id);
            const legalSpellBalls = spell.filter((ball) => ball.is_legal_delivery).length;
            const conceded = spell.reduce((sum, ball) => sum + ball.runs_off_bat + (["wide", "no_ball"].includes(ball.extra_type ?? "") ? ball.extra_runs : 0), 0);
            const byOver = new Map<number, OverlayBallEvent[]>();
            for (const ball of spell) byOver.set(ball.over_number, [...(byOver.get(ball.over_number) ?? []), ball]);
            const maidens = Array.from(byOver.values()).filter((over) => over.filter((ball) => ball.is_legal_delivery).length >= Math.max(match.balls_per_over ?? 6, 1)
              && over.reduce((sum, ball) => sum + ball.runs_off_bat + (["wide", "no_ball"].includes(ball.extra_type ?? "") ? ball.extra_runs : 0), 0) === 0).length;
            const wicketsTaken = spell.filter((ball) => ball.is_wicket && !["run_out", "retired_hurt", "retired_out"].includes(ball.dismissal_type ?? "")).length;
            const dots = spell.filter((ball) => ball.is_legal_delivery && ball.runs_off_bat === 0 && ball.extra_runs === 0).length;
            const overs = overString(legalSpellBalls, Math.max(match.balls_per_over ?? 6, 1));
            triggerLowerThird({
              heading: "OVER COMPLETE · BOWLING SPELL",
              name: player?.full_name ?? "Bowler",
              photo: player?.avatar_url ?? null,
              primary: `${wicketsTaken}-${conceded} (${overs} ov)`,
              stats: [{ label: "MAIDENS", value: String(maidens) }, { label: "DOTS", value: String(dots) }, { label: "ECONOMY", value: legalSpellBalls ? (conceded * Math.max(match.balls_per_over ?? 6, 1) / legalSpellBalls).toFixed(2) : "0.00" }],
            });
            continue;
          }

          const throughIndex = activeBallEvents.findIndex((ball) => ball.id === event.id);
          const previousBalls = activeBallEvents.slice(0, throughIndex);
          const partnershipStart = previousBalls.map((ball) => ball.is_wicket).lastIndexOf(true) + 1;
          const previousPartnership = previousBalls.slice(partnershipStart).reduce((sum, ball) => sum + ball.runs_off_bat + ball.extra_runs, 0);
          const currentPartnership = activeBallEvents.slice(partnershipStart, throughIndex + 1).reduce((sum, ball) => sum + ball.runs_off_bat + ball.extra_runs, 0);
          for (const milestone of [50, 100]) {
            const key = `${inningsData.id}-${milestone}`;
            if (previousPartnership < milestone && currentPartnership >= milestone && !seenPartnershipMilestones.current.has(key)) {
              seenPartnershipMilestones.current.add(key);
              const batters = [event.striker_id, event.non_striker_id].map((id) => battingTeamPlayer(id, teamA, teamB));
              triggerLowerThird({
                heading: `${milestone} RUN PARTNERSHIP`,
                name: batters.map((batter) => batter?.full_name).filter(Boolean).join(" & ") || "Batting partnership",
                photo: null,
                primary: `${currentPartnership} runs together`,
                stats: [{ label: "TEAM SCORE", value: String(activeBallEvents.slice(0, throughIndex + 1).reduce((sum, ball) => sum + ball.runs_off_bat + ball.extra_runs, 0)) }, { label: "OVERS", value: overString(legalThroughEvent, Math.max(match.balls_per_over ?? 6, 1)) }],
              });
              break;
            }
          }
        }
      }
    }

    if (inningsData) {
      const innings = inningsData as unknown as OverlayInnings;
      const previous = previousInningsStatus.current;
      const sameInningsCompleted = previous?.id === innings.id && !previous.completed && innings.is_completed;
      const nextInningsStarted = previous !== null && innings.innings_number > previous.number;
      if (allowEventTriggers && config.theme === "royal_saffron" && previous && (sameInningsCompleted || nextInningsStarted)) {
        const battingTeamId = nextInningsStarted ? previous.battingTeamId : innings.batting_team_id;
        const inningsTeam = battingTeamId === teamA.id ? teamA : teamB;
        const finalRuns = nextInningsStarted ? previous.runs : innings.total_runs;
        const finalWickets = nextInningsStarted ? previous.wickets : innings.wickets;
        const finalLegalBalls = nextInningsStarted ? previous.legalBalls : innings.legal_balls;
        triggerLowerThird({
          heading: "INNINGS BREAK",
          name: inningsTeam.name,
          photo: inningsTeam.logo_url,
          primary: `${finalRuns}/${finalWickets} final score`,
          stats: [{ label: "OVERS", value: overString(finalLegalBalls, Math.max(match.balls_per_over ?? 6, 1)) }],
        });
      }
      previousInningsStatus.current = {
        id: innings.id,
        number: innings.innings_number,
        completed: innings.is_completed === true,
        battingTeamId: innings.batting_team_id,
        runs: innings.total_runs,
        wickets: innings.wickets,
        legalBalls: innings.legal_balls,
      };
    }

    if (config.test_event && config.test_event_ts && config.test_event_ts !== lastTestEventTs.current) {
      lastTestEventTs.current = config.test_event_ts;
      if (allowEventTriggers) triggerGraphic(config.test_event, config.theme);
    }

    setData({ match, innings: inningsData as unknown as OverlayInnings | null, teamA, teamB, events, summaryInnings, config, careerRuns, careerWickets });
  }, [matchId, triggerGraphic, triggerLowerThird]);

  useEffect(() => {
    void refreshData(false);
    const supabase = createPublicClient();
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
      if (graphicPhaseTimer.current) clearTimeout(graphicPhaseTimer.current);
      if (lowerThirdTimer.current) clearTimeout(lowerThirdTimer.current);
      if (lowerThirdExitTimer.current) clearTimeout(lowerThirdExitTimer.current);
      void supabase.removeChannel(channel);
    };
  }, [matchId, refreshData]);

  useEffect(() => {
    const introTimer = window.setTimeout(() => setIntroPhase("toss"), 2_000);
    const dismissTimer = window.setTimeout(() => setIntroPhase("done"), 6_000);
    return () => { window.clearTimeout(introTimer); window.clearTimeout(dismissTimer); };
  }, [matchId]);

  const speedEventTs = data?.config.speed_event_ts;
  const speedEventKph = data?.config.speed_kph;
  useEffect(() => {
    if (!speedEventTs || !speedEventKph || lastSpeedTs.current === speedEventTs) return;
    lastSpeedTs.current = speedEventTs;
    if (speedTimer.current) clearTimeout(speedTimer.current);
    setSpeedVisible(true);
    speedTimer.current = setTimeout(() => setSpeedVisible(false), 2_000);
    return () => { if (speedTimer.current) clearTimeout(speedTimer.current); };
  }, [speedEventTs, speedEventKph]);

  const graphicRequestTs = data?.config.graphic_request_ts;
  const graphicRequest = data?.config.graphic_request;
  useEffect(() => {
    if (!data || !graphicRequestTs || !graphicRequest || lastGraphicTs.current === graphicRequestTs) return;
    lastGraphicTs.current = graphicRequestTs;
    if (graphicRequest === "clear") { setLowerThird(null); setStatGraphic(null); return; }
    if (["striker", "non_striker", "bowler"].includes(graphicRequest)) {
      const playerId = graphicRequest === "striker" ? data.innings?.striker_id : graphicRequest === "non_striker" ? data.innings?.non_striker_id : data.innings?.current_bowler_id;
      const player = [...data.teamA.players, ...data.teamB.players].find((entry) => entry.id === playerId);
      if (player) {
        const stats = battingRuns(data.events, player.id);
        const balls = data.events.filter((event) => event.striker_id === player.id && event.extra_type !== "wide");
        const fours = balls.filter((event) => event.runs_off_bat === 4).length;
        const sixes = balls.filter((event) => event.runs_off_bat === 6).length;
        triggerLowerThird({ heading: "THIS INNINGS", name: player.full_name, photo: player.avatar_url, primary: `${stats.runs}${graphicRequest === "striker" ? "*" : ""} (${stats.balls})`, stats: [{ label: "STRIKE RATE", value: stats.balls ? (stats.runs * 100 / stats.balls).toFixed(1) : "0.0" }, { label: "4s", value: String(fours) }, { label: "6s", value: String(sixes) }] });
      }
    } else {
      if (statGraphicTimer.current) clearTimeout(statGraphicTimer.current);
      setStatGraphic(graphicRequest);
      if (!["Scorecard", "Batting Score", "Bowling Score", "Match Summary", "Team Squads", "team_a_squad", "team_b_squad", "Two Team Comparison"].includes(graphicRequest)) {
        statGraphicTimer.current = setTimeout(() => setStatGraphic(null), 3_500);
      }
    }
  }, [data, graphicRequest, graphicRequestTs, triggerLowerThird]);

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
  const queryTheme = themeOverride === "2" ? "modern_carbon" : themeOverride === "3" ? "royal_saffron" : themeOverride === "1" ? "broadcast_blue" : themeOverride;
  const themeId: OverlayThemeId = queryTheme === "modern_carbon" || queryTheme === "royal_saffron" ? queryTheme : queryTheme === "broadcast_blue" ? "broadcast_blue" : config.theme === "modern_carbon" || config.theme === "royal_saffron" ? config.theme : "broadcast_blue";

  if (themeId === "royal_saffron") {
    return <RoyalSaffronOverlay match={match} innings={innings} summaryInnings={data.summaryInnings} teamA={teamA} teamB={teamB} battingTeam={battingTeam} bowlingTeam={bowlingTeam} striker={striker} nonStriker={nonStriker} bowler={bowler} runs={runs} wickets={wickets} legalBalls={legalBalls} ballsPerOver={ballsPerOver} overEvents={overEvents} allEvents={events} target={target} runsNeeded={runsNeeded} ballsRemaining={ballsRemaining} crr={legalBalls ? (runs * ballsPerOver / legalBalls).toFixed(2) : "0.00"} tossSummary={tossSummary} bowlerRuns={bowlerRuns} bowlerWickets={bowlerWickets} bowlerOvers={bowlerOvers} matchTitle={matchTitle} activeGraphic={config.active_graphic} showScoreBug={config.show_score_bug} showCareerRuns={config.show_career_runs === true} showCareerWickets={config.show_career_wickets === true} careerRuns={data.careerRuns} careerWickets={data.careerWickets} graphic={graphic} lowerThird={lowerThird} speedKph={config.speed_kph ?? null} speedVisible={speedVisible} statGraphic={statGraphic} introPhase={introPhase} />;
  }

  return (
    <main className={`jamcric-overlay-canvas${themeId === "modern_carbon" ? " theme-modern-carbon" : " theme-broadcast-blue"}`} aria-label="JamCric broadcast graphics">
      {config.active_graphic === "vs_card" && <VsMatchCard match={match} teamA={teamA} teamB={teamB} matchTitle={matchTitle} />}
      {displaySquad && <TeamSquadGraphic team={displaySquad} matchTitle={matchTitle} tossSummary={tossSummary} />}
      {config.active_graphic === "none" && config.show_score_bug !== false && <ScoreBug innings={innings} teamA={teamA} teamB={teamB} striker={striker} nonStriker={nonStriker} bowler={bowler} runs={runs} wickets={wickets} legalBalls={legalBalls} ballsPerOver={ballsPerOver} events={overEvents} allEvents={events} target={target} runsNeeded={runsNeeded} ballsRemaining={ballsRemaining} tossSummary={tossSummary} bowlerRuns={bowlerRuns} bowlerWickets={bowlerWickets} bowlerOvers={bowlerOvers} showCareerRuns={config.show_career_runs === true} showCareerWickets={config.show_career_wickets === true} careerRuns={data.careerRuns} careerWickets={data.careerWickets} />}
      {graphic && <BroadcastEventGraphic key={graphic.id} event={graphic.event} theme={themeId} />}
    </main>
  );
}

function RoyalSaffronOverlay({ match, innings, summaryInnings, teamA, teamB, battingTeam, bowlingTeam, striker, nonStriker, bowler, runs, wickets, legalBalls, ballsPerOver, overEvents, allEvents, target, runsNeeded, ballsRemaining, crr, tossSummary, bowlerRuns, bowlerWickets, bowlerOvers, matchTitle, activeGraphic, showScoreBug, showCareerRuns, showCareerWickets, careerRuns, careerWickets, graphic, lowerThird, speedKph, speedVisible, statGraphic, introPhase }: {
  match: OverlayMatch;
  innings: OverlayInnings | null;
  summaryInnings: OverlayState["summaryInnings"];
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
  showCareerRuns: boolean;
  showCareerWickets: boolean;
  careerRuns: Record<string, number>;
  careerWickets: Record<string, number>;
  graphic: OverlayGraphicState | null;
  lowerThird: LowerThirdData | null;
  speedKph: number | null;
  speedVisible: boolean;
  statGraphic: string | null;
  introPhase: "teams" | "toss" | "done";
}) {
  const selectedSquad = activeGraphic === "team_a_squad" ? teamA : activeGraphic === "team_b_squad" ? teamB : null;
  const strikerStats = striker ? battingRuns(allEvents, striker.id) : { runs: 0, balls: 0 };
  const nonStrikerStats = nonStriker ? battingRuns(allEvents, nonStriker.id) : { runs: 0, balls: 0 };
  const thisOver = Array.from({ length: 6 }, (_, index) => overEvents[index]);
  const summaryGraphic = ["Scorecard", "Batting Score", "Bowling Score", "Match Summary", "Team Squads", "team_a_squad", "team_b_squad", "Two Team Comparison"].includes(statGraphic ?? "");
  const showScore = !summaryGraphic && (activeGraphic === "none" || ["striker", "non_striker", "bowler", "Current Run Rate", "Required Run Rate", "Need Run", "Toss", "Partnership"].includes(activeGraphic)) && showScoreBug !== false;
  const extras = allEvents.reduce((total, event) => total + event.extra_runs, 0);
  const lastWicketIndex = allEvents.map((event) => event.is_wicket).lastIndexOf(true);
  const partnershipRuns = allEvents.slice(lastWicketIndex + 1).reduce((sum, event) => sum + event.runs_off_bat + event.extra_runs, 0);
  const graphicWord = graphic?.event === "FOUR" ? "4" : graphic?.event === "SIX" ? "6" : "WICKET";
  const graphicPhrase = graphic?.event === "FOUR" ? "FOUR" : graphic?.event === "SIX" ? "SIX" : "WICKET";

  return <main className="bc-root" aria-label="JamCric Royal Blue and Saffron broadcast overlay"><div className="bc-stage" data-bc-match={match.id}>
    {introPhase !== "done" && <div className={`bc-intro-ticker ${introPhase}`}><div><b className="team-a">{shortName(teamA)}</b><span> VS </span><b className="team-b">{shortName(teamB)}</b><small>{match.venue || "VENUE TO BE CONFIRMED"}</small></div><strong>{introPhase === "teams" ? `${match.cricket_format.toUpperCase()} MATCH` : tossSummary.toUpperCase()}</strong></div>}
    {activeGraphic === "vs_card" && <BcMatchupCard match={match} teamA={teamA} teamB={teamB} matchTitle={matchTitle} />}
    {selectedSquad && <BcSquadCard team={selectedSquad} matchTitle={matchTitle} tossSummary={tossSummary} />}
    {summaryGraphic && <BcBroadcastSummary graphic={statGraphic ?? "Scorecard"} match={match} innings={innings} summaryInnings={summaryInnings} teamA={teamA} teamB={teamB} battingTeam={battingTeam} events={allEvents} runs={runs} wickets={wickets} legalBalls={legalBalls} ballsPerOver={ballsPerOver} />}
    {showScore && <>
      <section className="bc-bug is-live" aria-label="Live score bug">
        <div className="bc-bug__team"><span className="bc-bug__logo" style={teamLogoStyle(battingTeam.logo_url)}>{!battingTeam.logo_url && shortName(battingTeam).slice(0, 3)}</span><strong className="bc-bug__code">{shortName(battingTeam)}</strong><b className="bc-bug__score">{runs}-{wickets}</b><span className="bc-bug__overs">{overString(legalBalls, ballsPerOver)}<small>OVR · P{innings?.innings_number ?? 1}</small></span></div>
        <div className="bc-bug__batters"><div><div className={`bc-bat ${striker ? "is-strike" : ""} ${striker && allEvents.some((ball) => ball.is_wicket && ball.dismissed_player_id === striker.id) ? "is-dismissed" : ""}`}><span className="bc-bat__name">{striker?.full_name ?? "—"}</span><b className="bc-bat__runs">{strikerStats.runs}<small>({strikerStats.balls})</small></b></div>{showCareerRuns && striker && <small className="bc-career-stat">CAREER {careerRuns[striker.id] ?? 0} RUNS</small>}</div><div><div className={`bc-bat ${nonStriker && allEvents.some((ball) => ball.is_wicket && ball.dismissed_player_id === nonStriker.id) ? "is-dismissed" : ""}`}><span className="bc-bat__name">{nonStriker?.full_name ?? "—"}</span><b className="bc-bat__runs">{nonStrikerStats.runs}<small>({nonStrikerStats.balls})</small></b></div>{showCareerRuns && nonStriker && <small className="bc-career-stat">CAREER {careerRuns[nonStriker.id] ?? 0} RUNS</small>}</div></div>
        <div className={`bc-bug__tile ${statGraphic ? "has-stat-graphic" : ""}`}><b>{statGraphic ? statGraphic.toUpperCase() : target === null ? "TOSS" : `TARGET ${target}`}</b><span>{statGraphic === "Current Run Rate" ? crr : statGraphic === "Required Run Rate" ? (target !== null && ballsRemaining ? ((runsNeeded ?? 0) * ballsPerOver / ballsRemaining).toFixed(2) : "—") : statGraphic === "Need Run" ? `${runsNeeded ?? "—"} OFF ${ballsRemaining}` : statGraphic === "Partnership" ? `${partnershipRuns} RUNS` : statGraphic === "Toss" ? tossSummary : target === null ? tossSummary.replace(/ won the toss.*$/i, "") : `NEED ${runsNeeded} OFF ${ballsRemaining}`}</span><small>{statGraphic ? "LIVE MATCH STATISTICS" : `CRR ${crr} · EXTRAS ${extras}`}</small></div>
        <div className="bc-bug__vs"><span>v {shortName(bowlingTeam)}</span><i className="bc-bug__logo" style={teamLogoStyle(bowlingTeam.logo_url)} /></div>
        <div className="bc-bug__bowler"><div className={`bc-bug__bowler-stats ${speedVisible ? "is-swapped" : ""}`}><strong className="bc-bowl__name">{bowler?.full_name.split(" ").slice(-1)[0] ?? "Bowler"}</strong><b className="bc-bowl__fig">{bowlerWickets}-{bowlerRuns}<small> ({bowlerOvers})</small></b><strong className="bc-speed">SPEED {speedKph} KPH</strong></div>{showCareerWickets && bowler && <small className="bc-career-stat">CAREER {careerWickets[bowler.id] ?? 0} WICKETS</small>}<div className="bc-bug__balls">{thisOver.map((event, index) => <span key={event?.id ?? index} className={`bc-ball ${!event ? "" : event.is_wicket ? "is-wicket" : event.runs_off_bat === 4 ? "is-four" : event.runs_off_bat === 6 ? "is-six" : event.extra_type === "wide" ? "is-wide" : event.runs_off_bat ? "is-run" : "is-dot"}`}>{event ? ballText(event) : ""}</span>)}</div></div>
      </section>
      {target !== null && <div className="bc-target is-live"><b className="bc-target__label">TARGET {target}</b><span className="bc-target__text">NEED <b>{runsNeeded}</b> RUNS OFF {ballsRemaining} BALLS</span><i className="bc-target__progress" style={{ "--progress": `${target ? Math.min(runs / target, 1) : 0}` } as React.CSSProperties}/></div>}
    </>}
    {lowerThird && <section key={lowerThird.id} className={`bc-lt bc-lt--right ${lowerThird.phase}`} aria-label={lowerThird.heading}>
      <div className="bc-lt__tag">{lowerThird.heading}</div>
      <div className="bc-lt__photo" style={teamLogoStyle(lowerThird.photo)} />
      <div className="bc-lt__name"><b>{lowerThird.name}</b><strong className="bc-lt__big">{lowerThird.primary}</strong></div>
      <div className="bc-lt__stats">{lowerThird.stats.map((stat) => <span key={stat.label}><i>{stat.label}</i><b>{stat.value}</b></span>)}</div>
    </section>}
    {graphic && <div key={graphic.id} className={`bc-event event-${graphic.event.toLowerCase()} ${graphic.phase}`}><div className="bc-event__flash"/><div className="bc-event__burst"/><div className="bc-event__core"><div className="bc-event__word" aria-label={graphicWord}/></div><div className="bc-event__tape"><span className="bc-event__tape-text" aria-label={`${graphicPhrase} ${graphicPhrase} ${graphicPhrase}`}/></div></div>}
  </div></main>;
}

function BcSquadCard({ team, matchTitle, tossSummary }: { team: OverlayTeam; matchTitle: string; tossSummary: string }) {
  const captain = team.players.find((player) => player.is_captain);
  const battingOrder = [...team.players].sort((a, b) => (a.jersey_number ?? Number.MAX_SAFE_INTEGER) - (b.jersey_number ?? Number.MAX_SAFE_INTEGER));
  return <section className="bc-squad is-live"><div className="bc-squad__main"><header className="bc-squad__header"><span className="bc-squad__logo" style={teamLogoStyle(team.logo_url)}>{!team.logo_url && shortName(team).slice(0, 3)}</span><h1 className="bc-squad__title">{team.name}</h1></header><p className="bc-squad__sub">{shortName(team)} · {matchTitle}</p><div className="bc-squad__grid">{battingOrder.map((player, index) => <article className="bc-pcard" key={player.id} style={{ "--i": index } as React.CSSProperties}><div className="bc-pcard__photo"><PlayerAvatar src={player.avatar_url} name={player.full_name} className="bc-pcard__photo-image"/></div><span className="bc-pcard__pos">AT {index + 1}</span><PlayerRoleIcon role={player.playing_role}/><div className="bc-pcard__label"><b>{player.full_name}</b><span>{roleLabel(player.playing_role)}</span></div></article>)}</div><footer className="bc-squad__foot">{tossSummary}</footer></div><aside className="bc-squad__cap"><div className="bc-squad__cap-photo"><PlayerAvatar src={captain?.avatar_url} name={captain?.full_name ?? "Team captain"} className="bc-captain-photo"/></div><span className="bc-squad__cap-badge">C</span><div className="bc-squad__cap-info"><strong className="name">{captain?.full_name ?? team.name}</strong><span className="role"><b>CAPTAIN</b><PlayerRoleIcon role={captain?.playing_role} /></span></div></aside></section>;
}

function BcMatchupCard({ match, teamA, teamB, matchTitle }: { match: OverlayMatch; teamA: OverlayTeam; teamB: OverlayTeam; matchTitle: string }) {
  const captainA = teamA.players.find((player) => player.is_captain);
  const captainB = teamB.players.find((player) => player.is_captain);
  return <section className="bc-matchup is-live"><div className="bc-matchup__label">{matchTitle} · {match.cricket_format}</div><div className="bc-matchup__side bc-matchup__side--a"><div className="bc-matchup__emblem" style={teamLogoStyle(teamA.logo_url)}/><div className="bc-matchup__team">{teamA.name}<PlayerAvatar src={captainA?.avatar_url} name={captainA?.full_name ?? `${teamA.name} captain`} className="bc-matchup-captain"/></div></div><b className="bc-matchup__vs">VS</b><div className="bc-matchup__side bc-matchup__side--b"><div className="bc-matchup__emblem" style={teamLogoStyle(teamB.logo_url)}/><div className="bc-matchup__team">{teamB.name}<PlayerAvatar src={captainB?.avatar_url} name={captainB?.full_name ?? `${teamB.name} captain`} className="bc-matchup-captain"/></div></div><footer className="bc-matchup__venue">LIVE FROM {match.venue || "THE GROUND"}</footer></section>;
}

function BcBroadcastSummary({ graphic, match, innings, summaryInnings, teamA, teamB, battingTeam, events, runs, wickets, legalBalls, ballsPerOver }: {
  graphic: string; match: OverlayMatch; innings: OverlayInnings | null; summaryInnings: OverlayState["summaryInnings"]; teamA: OverlayTeam; teamB: OverlayTeam; battingTeam: OverlayTeam; events: OverlayBallEvent[]; runs: number; wickets: number; legalBalls: number; ballsPerOver: number;
}) {
  if (graphic === "Match Summary") return <BcMatchSummaryCard match={match} summaryInnings={summaryInnings} teamA={teamA} teamB={teamB} ballsPerOver={ballsPerOver} />;
  const squadTeam = graphic === "team_a_squad" ? teamA : graphic === "team_b_squad" ? teamB : null;
  const batterIds = Array.from(new Set(events.map((event) => event.striker_id)));
  const batters = batterIds.map((id) => {
    const player = [...teamA.players, ...teamB.players].find((entry) => entry.id === id);
    const faced = events.filter((event) => event.striker_id === id && event.extra_type !== "wide");
    const r = faced.reduce((sum, event) => sum + event.runs_off_bat, 0);
    return { id, player, faced, runs: r, fours: faced.filter((event) => event.runs_off_bat === 4).length, sixes: faced.filter((event) => event.runs_off_bat === 6).length, dismissal: events.find((event) => event.is_wicket && event.dismissed_player_id === id) };
  });
  const top = [...batters].sort((a, b) => b.runs - a.runs)[0];
  const bowlerIds = Array.from(new Set(events.map((event) => event.bowler_id)));
  const bowlers = bowlerIds.map((id) => {
    const player = [...teamA.players, ...teamB.players].find((entry) => entry.id === id);
    const balls = events.filter((event) => event.bowler_id === id);
    const legal = balls.filter((event) => event.is_legal_delivery).length;
    const conceded = balls.reduce((sum, event) => sum + event.runs_off_bat + (["wide", "no_ball"].includes(event.extra_type ?? "") ? event.extra_runs : 0), 0);
    const wkts = balls.filter((event) => event.is_wicket && !["run_out", "retired_hurt", "retired_out"].includes(event.dismissal_type ?? "")).length;
    return { id, player, balls, legal, conceded, wickets: wkts, economy: legal ? (conceded * ballsPerOver / legal).toFixed(2) : "0.00" };
  });
  return <section className="bc-summary-card is-live"><header><div><small>CHAMPIONSHIP ROYAL &amp; SAFFRON</small><h1>{graphic === "Bowling Score" ? "BOWLING & FALL OF WICKETS" : graphic === "Two Team Comparison" ? "TEAM COMPARISON" : graphic === "Match Summary" ? "MATCH SUMMARY" : squadTeam ? `${squadTeam.name} SQUAD` : `${battingTeam.name} SCORECARD`}</h1><p>{match.venue || "MATCH CENTRE"} · {match.cricket_format.toUpperCase()}</p></div><strong>{runs}/{wickets}<small>{overString(legalBalls, ballsPerOver)} OVERS</small></strong></header>{squadTeam ? <div className="bc-summary-squad">{squadTeam.players.map((player, index) => <div key={player.id}><span>{index + 1}</span><b>{player.full_name}</b><small>{player.playing_role || "PLAYER"}</small></div>)}</div> : graphic === "Bowling Score" ? <><div className="bc-summary-table"><div className="head"><span>BOWLER</span><span>OVERS</span><span>MAIDENS</span><span>RUNS</span><span>WICKETS</span><span>ECONOMY</span></div>{bowlers.map((bowler) => <div key={bowler.id}><b>{bowler.player?.full_name ?? "Bowler"}</b><span>{overString(bowler.legal, ballsPerOver)}</span><span>—</span><span>{bowler.conceded}</span><span>{bowler.wickets}</span><span>{bowler.economy}</span></div>)}</div><div className="bc-fow"><b>FALL OF WICKETS</b><div>{events.filter((event) => event.is_wicket).map((event, index) => { const end = events.indexOf(event); const scoreAtFall = events.slice(0, end + 1).reduce((sum, ball) => sum + ball.runs_off_bat + ball.extra_runs, 0); const ordinal = ["1st", "2nd", "3rd"][index] ?? `${index + 1}th`; return <span key={event.id}><i>{ordinal}</i><strong>{scoreAtFall}</strong></span>; })}{!events.some((event) => event.is_wicket) && <small>No wickets</small>}</div></div><footer><span>OVERS {overString(legalBalls, ballsPerOver)} · EXTRAS {events.reduce((sum, event) => sum + event.extra_runs, 0)}</span><strong>{runs}-{wickets}</strong></footer></> : graphic === "Two Team Comparison" ? <div className="bc-summary-compare"><article><b>{teamA.name}</b><strong>{innings?.batting_team_id === teamA.id ? `${runs}/${wickets}` : "—"}</strong><span>{innings?.batting_team_id === teamA.id ? overString(legalBalls, ballsPerOver) : "Yet to bat"}</span></article><i>VS</i><article><b>{teamB.name}</b><strong>{innings?.batting_team_id === teamB.id ? `${runs}/${wickets}` : "—"}</strong><span>{innings?.batting_team_id === teamB.id ? overString(legalBalls, ballsPerOver) : "Yet to bat"}</span></article></div> : <><div className="bc-summary-table"><div className="head"><span>BATTER</span><span>DISMISSAL</span><span>R</span><span>B</span><span>4s</span><span>6s</span><span>SR</span></div>{batters.map((batter) => <div key={batter.id}><b>{batter.player?.full_name ?? "Batter"}</b><span>{batter.dismissal?.dismissal_type?.replaceAll("_", " ") || "not out"}</span><span>{batter.runs}</span><span>{batter.faced.length}</span><span>{batter.fours}</span><span>{batter.sixes}</span><span>{batter.faced.length ? (batter.runs * 100 / batter.faced.length).toFixed(1) : "0.0"}</span></div>)}</div>{top && <aside className="bc-summary-hero"><PlayerAvatar src={top.player?.avatar_url} name={top.player?.full_name ?? "Top scorer"} className="bc-summary-avatar"/><small>TOP SCORER</small><b>{top.player?.full_name}</b><strong>{top.runs}<i> ({top.faced.length})</i></strong><span>STRIKE RATE {top.faced.length ? (top.runs * 100 / top.faced.length).toFixed(1) : "0.0"}</span><span>4s {top.fours} · 6s {top.sixes}</span></aside>}<footer><b>{match.result_summary || "INNINGS SCORECARD"}</b><span>EXTRAS {events.reduce((sum, event) => sum + event.extra_runs, 0)} · TOTAL {runs}/{wickets}</span></footer></>}</section>;
}

function BcMatchSummaryCard({ match, summaryInnings, teamA, teamB, ballsPerOver }: {
  match: OverlayMatch; summaryInnings: OverlayState["summaryInnings"]; teamA: OverlayTeam; teamB: OverlayTeam; ballsPerOver: number;
}) {
  const sides = summaryInnings.map(({ innings, events }) => {
    const batTeam = innings.batting_team_id === teamA.id ? teamA : teamB;
    const bowlTeam = innings.bowling_team_id === teamA.id ? teamA : teamB;
    const batters = Array.from(new Set(events.map((event) => event.striker_id))).map((id) => {
      const player = [...teamA.players, ...teamB.players].find((entry) => entry.id === id);
      const faced = events.filter((event) => event.striker_id === id && event.extra_type !== "wide");
      return { name: player?.full_name ?? "Batter", runs: faced.reduce((sum, event) => sum + event.runs_off_bat, 0), balls: faced.length };
    }).sort((a, b) => b.runs - a.runs).slice(0, 4);
    const bowlers = Array.from(new Set(events.map((event) => event.bowler_id))).map((id) => {
      const player = [...teamA.players, ...teamB.players].find((entry) => entry.id === id);
      const spell = events.filter((event) => event.bowler_id === id);
      const legal = spell.filter((event) => event.is_legal_delivery).length;
      const conceded = spell.reduce((sum, event) => sum + event.runs_off_bat + (["wide", "no_ball"].includes(event.extra_type ?? "") ? event.extra_runs : 0), 0);
      const taken = spell.filter((event) => event.is_wicket && !["run_out", "retired_hurt", "retired_out"].includes(event.dismissal_type ?? "")).length;
      return { name: player?.full_name ?? "Bowler", wickets: taken, conceded, overs: overString(legal, ballsPerOver) };
    }).sort((a, b) => b.wickets - a.wickets || a.conceded - b.conceded).slice(0, 4);
    return { innings, events, batTeam, bowlTeam, batters, bowlers };
  });
  const captainA = teamA.players.find((player) => player.is_captain);
  const captainB = teamB.players.find((player) => player.is_captain);
  return <section className="bc-match-summary is-live"><header><div className="bc-match-summary__logos"><span style={teamLogoStyle(teamA.logo_url)} aria-label={teamA.name}/><span style={teamLogoStyle(teamB.logo_url)} aria-label={teamB.name}/></div><div className="bc-match-summary__heading"><small>JAMCRIC · MATCH CENTRE</small><h1>MATCH SUMMARY</h1><p>{teamA.name} vs {teamB.name} · {match.cricket_format.toUpperCase()} · {match.venue || "Venue not set"}</p></div></header><div className="bc-match-summary__content"><div className="bc-match-summary__innings">{[1, 2].map((number) => { const side = sides.find((entry) => entry.innings.innings_number === number); return <article key={number} className={`innings-${number} ${!side ? "is-pending" : ""}`}><div className="bc-match-summary__innings-title"><b>{number === 1 ? "1ST" : "2ND"} INNINGS · {side?.batTeam.name ?? (number === 1 ? teamA.name : teamB.name)}</b><strong>{side ? `${side.innings.total_runs}/${side.innings.wickets}` : "YET TO BAT"}<small>{side ? `${overString(side.innings.legal_balls, ballsPerOver)} OVERS` : ""}</small></strong></div>{side ? <div className="bc-match-summary__performers"><section><small>TOP BATTERS · R / B</small>{side.batters.map((batter) => <p key={batter.name}><b>{batter.name}</b><span>{batter.runs} / {batter.balls}</span></p>)}</section><section><small>TOP BOWLERS · W / R / O</small>{side.bowlers.map((bowler) => <p key={bowler.name}><b>{bowler.name}</b><span>{bowler.wickets}-{bowler.conceded} · {bowler.overs}</span></p>)}</section></div> : <div className="bc-match-summary__pending">Innings data will appear when the innings starts.</div>}</article>; })}</div><aside className="bc-match-summary__heroes"><div className="captain captain-a"><PlayerAvatar src={captainA?.avatar_url} name={captainA?.full_name ?? `${teamA.name} captain`} className="bc-match-summary__photo"/><small>{captainA?.full_name ?? "CAPTAIN"}</small><b>{teamA.name}</b></div><div className="captain captain-b"><PlayerAvatar src={captainB?.avatar_url} name={captainB?.full_name ?? `${teamB.name} captain`} className="bc-match-summary__photo"/><small>{captainB?.full_name ?? "CAPTAIN"}</small><b>{teamB.name}</b></div></aside></div><footer>{match.result_summary || "MATCH IN PROGRESS"}</footer></section>;
}

function teamLogoStyle(url: string | null | undefined): React.CSSProperties {
  return url ? { backgroundImage: `url("${url.replaceAll('"', "%22")}")` } : {};
}

function PlayerRoleIcon({ role }: { role: string | null | undefined }) {
  const normalized = role?.toLowerCase() ?? "";
  const keeper = normalized.includes("keeper");
  const batter = normalized.includes("batter") || normalized.includes("all-rounder");
  const bowler = normalized.includes("bowler") || normalized.includes("all-rounder");
  return <span className="bc-pcard__role-icon" aria-label={roleLabel(role ?? null)} title={roleLabel(role ?? null)}><svg viewBox="0 0 32 32" fill="none" aria-hidden="true" stroke="currentColor" strokeWidth="2.2" strokeLinecap="round" strokeLinejoin="round">{keeper ? <><path d="M7 14 9 6l7 4 7-4 2 8-2 11h-6l-1-8-1 8H9L7 14Z"/><path d="m9 17 6 2m8-2-6 2"/></> : <>{batter && <><path d="m7 24 4 4 15-15-4-4L7 24Z"/><path d="m19 9 4 4"/></>}{bowler && <><circle cx="11" cy="11" r="6"/><path d="M7 7c4 1 6 4 7 8m-7-6 7 5"/></>}</>}</svg></span>;
}

function ScoreBug({ innings, teamA, teamB, striker, nonStriker, bowler, runs, wickets, legalBalls, ballsPerOver, events, allEvents, target, runsNeeded, ballsRemaining, tossSummary, bowlerRuns, bowlerWickets, bowlerOvers, showCareerRuns, showCareerWickets, careerRuns, careerWickets }: {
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
  showCareerRuns: boolean;
  showCareerWickets: boolean;
  careerRuns: Record<string, number>;
  careerWickets: Record<string, number>;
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
        <div className="bug-batter"><span className="bug-strike">{striker ? "▶" : " "}</span><strong>{striker?.full_name ?? "—"}</strong><span className="bug-batter-figures">{strikerRuns.runs}<small>{strikerRuns.balls}</small>{showCareerRuns && striker && <small className="bug-career-stat">CAREER {careerRuns[striker.id] ?? 0} RUNS</small>}</span></div>
        <div className="bug-batter"><span className="bug-strike"/><strong>{nonStriker?.full_name ?? "—"}</strong><span className="bug-batter-figures">{nonStrikerRuns.runs}<small>{nonStrikerRuns.balls}</small>{showCareerRuns && nonStriker && <small className="bug-career-stat">CAREER {careerRuns[nonStriker.id] ?? 0} RUNS</small>}</span></div>
      </div>
      <div className="bug-center-pill">
        <div className="bug-context"><span>{target !== null ? `TARGET ${target}` : "TOSS"}</span><strong>{target !== null ? `NEED ${runsNeeded} OFF ${ballsRemaining}` : tossSummary.replace(/ won the toss.*$/i, "")}</strong></div>
        <span className="bug-versus">v {shortName(bowlingTeam)}</span>
        <TeamMark team={bowlingTeam} small />
      </div>
      <div className="bug-bowler">
        <div className="bug-bowler-info"><strong>{bowler ? bowler.full_name.split(" ").slice(-1)[0] : "Bowler"}</strong><span><b>{bowlerWickets}-{bowlerRuns}</b><small>{bowlerOvers}</small>{showCareerWickets && bowler && <small className="bug-career-stat">CAREER {careerWickets[bowler.id] ?? 0} W</small>}</span></div>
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
