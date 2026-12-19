"use client";

import { useEffect, useRef, useState, type FormEvent, type ReactNode } from "react";
import Link from "next/link";
import { useRouter } from "next/navigation";
import { createClient } from "@/lib/supabase/client";
import { MatchDeleteDialog } from "@/components/matches/MatchDeleteMenu";
import { overlayThemes, type OverlayThemeId } from "@/lib/overlayThemes";

export interface ScorerPlayer {
  id: string;
  full_name: string;
  player_code: string;
  jersey_number: number | null;
  avatar_url: string | null;
  batting_style: string | null;
  bowling_style: string | null;
  playing_role: string | null;
  is_playing_xi: boolean;
  has_match_row: boolean;
}

export interface ScorerTeam {
  id: string;
  name: string;
  short_name: string | null;
  logo_url: string | null;
  players: ScorerPlayer[];
}

export interface ScorerRules {
  wide_runs?: number;
  no_ball_runs?: number;
  free_hit_on_nb?: boolean;
  [key: string]: unknown;
}

export interface ScorerMatch {
  id: string;
  created_by: string | null;
  total_overs: number;
  balls_per_over: number | null;
  cricket_format: string;
  venue: string | null;
  match_date?: string | null;
  status: string;
  rules_config: ScorerRules | null;
  winner_team_id?: string | null;
  result_summary?: string | null;
}

export interface InningsExtras {
  wides: number;
  no_balls: number;
  byes: number;
  leg_byes: number;
}

export interface ScorerInnings {
  id: string;
  match_id: string;
  innings_number: number;
  batting_team_id: string;
  bowling_team_id: string;
  striker_id: string | null;
  non_striker_id: string | null;
  current_bowler_id: string | null;
  total_runs: number;
  wickets: number;
  legal_balls: number;
  extras: InningsExtras | null;
  target_runs: number | null;
  is_completed: boolean;
}

export type ExtraType = "wide" | "no_ball" | "bye" | "leg_bye" | null;
export type DismissalType = "bowled" | "caught" | "lbw" | "run_out" | "stumped" | "hit_wicket";
type OverlayGraphicMode = "none" | "vs_card" | "team_a_squad" | "team_b_squad";
type OverlayTestEvent = "FOUR" | "SIX" | "WICKET";
type OverlayTheme = OverlayThemeId;
const overlayThemeLabels: Record<OverlayThemeId, string> = {
  broadcast_blue: "Theme 1: Classic Royal",
  modern_carbon: "Theme 2: Modern Carbon",
  royal_saffron: "Theme 3 · Royal Blue / Saffron",
  emerald_diagonal: "Theme 4 · Emerald Diagonal Broadcast",
};

export interface ScorerEvent {
  id: string;
  match_id: string;
  innings_id: string;
  ball_sequence: number;
  over_number: number;
  ball_in_over: number;
  striker_id: string;
  non_striker_id: string;
  bowler_id: string;
  runs_off_bat: number;
  extra_runs: number;
  extra_type: ExtraType;
  is_legal_delivery: boolean;
  is_free_hit: boolean;
  is_wicket: boolean;
  dismissal_type: string | null;
  dismissed_player_id: string | null;
  fielder_id: string | null;
  commentary: string | null;
  is_deleted: boolean;
}

interface ScoreboardInningsData {
  innings: ScorerInnings;
  events: ScorerEvent[];
}

interface ScorerConsoleProps {
  match: ScorerMatch;
  innings: ScorerInnings;
  teamA: ScorerTeam;
  teamB: ScorerTeam;
  initialEvents: ScorerEvent[];
  userId: string;
  canControl: boolean;
}

interface EventInput {
  runsOffBat?: number;
  extraRuns?: number;
  extraType?: ExtraType;
  isLegal?: boolean;
  isWicket?: boolean;
  dismissalType?: DismissalType | null;
  dismissedPlayerId?: string | null;
  fielderId?: string | null;
  nextBatterId?: string | null;
}

const dismissalTypes: DismissalType[] = ["bowled", "caught", "lbw", "run_out", "stumped", "hit_wicket"];
const selectClass = "min-h-10 w-full rounded-lg border border-white/10 bg-[#0B1120] px-3 text-sm text-white outline-none focus:border-emerald-400/60";

function getError(error: unknown) {
  if (error instanceof Error) return error.message;
  if (typeof error === "object" && error !== null && "message" in error && typeof error.message === "string") return error.message;
  return "The action could not be completed.";
}

function activeEvents(events: ScorerEvent[]) {
  return events.filter((event) => !event.is_deleted).sort((a, b) => a.ball_sequence - b.ball_sequence);
}

function calculateTotals(events: ScorerEvent[]) {
  const active = activeEvents(events);
  const extras: InningsExtras = { wides: 0, no_balls: 0, byes: 0, leg_byes: 0 };
  for (const event of active) {
    if (event.extra_type === "wide") extras.wides += event.extra_runs;
    if (event.extra_type === "no_ball") extras.no_balls += event.extra_runs;
    if (event.extra_type === "bye") extras.byes += event.extra_runs;
    if (event.extra_type === "leg_bye") extras.leg_byes += event.extra_runs;
  }
  return {
    total_runs: active.reduce((total, event) => total + event.runs_off_bat + event.extra_runs, 0),
    wickets: active.filter((event) => event.is_wicket).length,
    legal_balls: active.filter((event) => event.is_legal_delivery).length,
    extras,
  };
}

function currentFreeHit(events: ScorerEvent[], enabled: boolean) {
  let freeHit = false;
  for (const event of activeEvents(events)) {
    if (event.is_legal_delivery) freeHit = false;
    if (enabled && event.extra_type === "no_ball") freeHit = true;
  }
  return freeHit;
}

function overText(legalBalls: number, ballsPerOver: number) {
  return `${Math.floor(legalBalls / ballsPerOver)}.${legalBalls % ballsPerOver}`;
}

function shortTeam(team: ScorerTeam) {
  return team.short_name || team.name;
}

function playerLabel(player: ScorerPlayer) {
  return player.full_name;
}

function eventLabel(event: ScorerEvent) {
  if (event.is_wicket) return "W";
  if (event.extra_type === "wide") return "WD";
  if (event.extra_type === "no_ball") return "NB";
  if (event.extra_type === "bye") return `B${event.extra_runs}`;
  if (event.extra_type === "leg_bye") return `LB${event.extra_runs}`;
  return String(event.runs_off_bat);
}

function batterFigures(events: ScorerEvent[], playerId: string) {
  const balls = activeEvents(events).filter((event) => event.striker_id === playerId && event.extra_type !== "wide");
  return {
    runs: balls.reduce((sum, event) => sum + event.runs_off_bat, 0),
    balls: balls.length,
  };
}

function bowlerFigures(events: ScorerEvent[], playerId: string, ballsPerOver: number) {
  const bowlerEvents = activeEvents(events).filter((event) => event.bowler_id === playerId);
  const legalBalls = bowlerEvents.filter((event) => event.is_legal_delivery).length;
  const conceded = (event: ScorerEvent) => event.runs_off_bat + ((event.extra_type === "wide" || event.extra_type === "no_ball") ? event.extra_runs : 0);
  const overNumbers = Array.from(new Set(bowlerEvents.filter((event) => event.is_legal_delivery).map((event) => event.over_number)));
  const maidens = overNumbers.filter((over) => {
    const overEvents = bowlerEvents.filter((event) => event.over_number === over);
    return overEvents.filter((event) => event.is_legal_delivery).length >= ballsPerOver && overEvents.reduce((sum, event) => sum + conceded(event), 0) === 0;
  }).length;
  const wickets = bowlerEvents.filter((event) => event.is_wicket && event.dismissal_type !== "run_out" && event.dismissal_type !== "retired_hurt" && event.dismissal_type !== "retired_out").length;
  return {
    figures: `${overText(legalBalls, ballsPerOver)}-${maidens}-${bowlerEvents.reduce((sum, event) => sum + conceded(event), 0)}-${wickets}`,
  };
}

function detailedBowlerFigures(events: ScorerEvent[], playerId: string, ballsPerOver: number) {
  const spell = activeEvents(events).filter((event) => event.bowler_id === playerId);
  const legalBalls = spell.filter((event) => event.is_legal_delivery).length;
  const runs = spell.reduce((sum, event) => sum + event.runs_off_bat + ((event.extra_type === "wide" || event.extra_type === "no_ball") ? event.extra_runs : 0), 0);
  const wickets = spell.filter((event) => event.is_wicket && !["run_out", "retired_hurt", "retired_out"].includes(event.dismissal_type ?? "")).length;
  const overs = Array.from(new Set(spell.filter((event) => event.is_legal_delivery).map((event) => event.over_number)));
  const maidens = overs.filter((over) => {
    const balls = spell.filter((event) => event.over_number === over);
    return balls.filter((event) => event.is_legal_delivery).length === ballsPerOver
      && balls.reduce((sum, event) => sum + event.runs_off_bat + ((event.extra_type === "wide" || event.extra_type === "no_ball") ? event.extra_runs : 0), 0) === 0;
  }).length;
  return { legalBalls, runs, wickets, maidens, economy: legalBalls ? (runs * ballsPerOver / legalBalls).toFixed(2) : "0.00" };
}

type CommentaryEventType = "dot" | "run" | "four" | "six" | "wicket" | "wide" | "noball" | "over_end" | "milestone" | "discussion" | "innings_break";
type CommentaryEmotion = "excited" | "sad" | "tense" | "frustrated" | "calm" | "celebration";
type CommentaryLine = { speaker: "host" | "expert"; text: string; emotion?: CommentaryEmotion; audioBase64?: string; audioMimeType?: string };
type CommentaryDiagnostics = { scriptEngine: "gemini" | "fallback"; ttsEngine: "gemini" | "edge" | "browser"; debugError?: string };
const commentaryTopics = ["ব্যাটারের প্রশংসা ও বর্তমান ফর্ম", "বোলারের লাইন, লেংথ ও পরিকল্পনা", "ফিল্ড সেটিং ও ফাঁকা জায়গা খুঁজে নেওয়া", "পিচ, আবহাওয়া ও আউটফিল্ড", "দর্শক, মাঠের পরিবেশ ও ম্যাচের উত্তেজনা", "রান রেট, জুটি ও লক্ষ্য তাড়া করার চাপ"];

export default function ScorerConsole({ match: initialMatch, innings: initialInnings, teamA: initialTeamA, teamB: initialTeamB, initialEvents, userId, canControl }: ScorerConsoleProps) {
  const router = useRouter();
  const [match, setMatch] = useState(initialMatch);
  const [innings, setInnings] = useState(initialInnings);
  const [teamA, setTeamA] = useState(initialTeamA);
  const [teamB, setTeamB] = useState(initialTeamB);
  const [events, setEvents] = useState(initialEvents);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState("");
  const [notice, setNotice] = useState("");
  const [showWicketPanel, setShowWicketPanel] = useState(false);
  const [showStudio, setShowStudio] = useState(false);
  const [showTopMenu, setShowTopMenu] = useState(false);
  const [showDeleteMatch, setShowDeleteMatch] = useState(false);
  const [activePickerRole, setActivePickerRole] = useState<"striker" | "non_striker" | "bowler" | null>(null);
  const [dismissalType, setDismissalType] = useState<DismissalType>("bowled");
  const [dismissedPlayerId, setDismissedPlayerId] = useState("");
  const [fielderId, setFielderId] = useState("");
  const [incomingPlayerId, setIncomingPlayerId] = useState("");
  const [noBallBatRuns, setNoBallBatRuns] = useState(0);
  const [otherExtraRuns, setOtherExtraRuns] = useState(1);
  const [quickAddTeamId, setQuickAddTeamId] = useState(initialTeamA.id);
  const [quickAddName, setQuickAddName] = useState("");
  const [quickAddJersey, setQuickAddJersey] = useState("");
  const [copied, setCopied] = useState(false);
  const [activeGraphic, setActiveGraphic] = useState<OverlayGraphicMode>("none");
  const [overlayTheme, setOverlayTheme] = useState<OverlayTheme>("broadcast_blue");
  const [showCareerRuns, setShowCareerRuns] = useState(false);
  const [showCareerWickets, setShowCareerWickets] = useState(false);
  const [overlayBusy, setOverlayBusy] = useState(false);
  const [overlayError, setOverlayError] = useState("");
  const [selectedSpeed, setSelectedSpeed] = useState<number | null>(null);
  const [selectedGraphic, setSelectedGraphic] = useState<string | null>(null);
  const [scoreboard, setScoreboard] = useState<ScoreboardInningsData[]>([]);
  const [scoreboardTab, setScoreboardTab] = useState<"scoreboard" | "overs">("scoreboard");
  const [scoreboardBusy, setScoreboardBusy] = useState(false);
  const [showScoreboard, setShowScoreboard] = useState(false);
  const [commentaryEnabled, setCommentaryEnabled] = useState(false);
  const [commentaryVolume, setCommentaryVolume] = useState(0.8);
  const [commentaryLatest, setCommentaryLatest] = useState("");
  const [commentaryDiagnostics, setCommentaryDiagnostics] = useState<CommentaryDiagnostics | null>(null);
  const [commentaryPending, setCommentaryPending] = useState(0);
  const [commentaryLoadingCount, setCommentaryLoadingCount] = useState(0);
  const commentaryQueue = useRef<Array<CommentaryLine & { eventType?: CommentaryEventType }>>([]);
  const commentaryPlaying = useRef(false);
  const commentaryVolumeRef = useRef(commentaryVolume);
  const commentaryAudio = useRef<HTMLAudioElement | null>(null);
  const commentaryPlaybackGeneration = useRef(0);
  const commentaryPriorityGeneration = useRef(0);
  const commentaryRequests = useRef(new Set<AbortController>());
  const discussionAbort = useRef<AbortController | null>(null);
  const isPrefetchingRef = useRef(false);
  const prefetchRetryTimer = useRef<ReturnType<typeof setTimeout> | null>(null);
  const discussionTopicIndex = useRef(0);
  const recentLines = useRef<string[]>([]);
  const commentaryEnabledRef = useRef(commentaryEnabled);

  useEffect(() => { commentaryVolumeRef.current = commentaryVolume; }, [commentaryVolume]);
  useEffect(() => { commentaryEnabledRef.current = commentaryEnabled; }, [commentaryEnabled]);

  function clearCommentaryPlayback() {
    commentaryPlaybackGeneration.current += 1;
    commentaryQueue.current = [];
    commentaryAudio.current?.pause();
    commentaryAudio.current = null;
    if (typeof window !== "undefined" && "speechSynthesis" in window) window.speechSynthesis.cancel();
    commentaryPlaying.current = false;
    setCommentaryPending(0);
  }

  function queueCommentary(lines: CommentaryLine[], eventType?: CommentaryEventType, prioritize = false) {
    if (prioritize) clearCommentaryPlayback();
    commentaryQueue.current.push(...lines.map((line) => ({ ...line, eventType })));
    setCommentaryPending(commentaryQueue.current.length + (commentaryPlaying.current ? 1 : 0));
    if (commentaryPlaying.current) return;
    commentaryPlaying.current = true;
    const generation = commentaryPlaybackGeneration.current;
    const playNext = () => {
      if (generation !== commentaryPlaybackGeneration.current) return;
      const line = commentaryQueue.current.shift();
      setCommentaryPending(commentaryQueue.current.length + (line ? 1 : 0));
      if (commentaryQueue.current.length <= 1 && commentaryEnabledRef.current) startDiscussionRef.current();
      if (!line) {
        commentaryPlaying.current = false;
        commentaryAudio.current = null;
        return;
      }
      setCommentaryLatest(`${line.speaker === "host" ? "Host" : "Expert"}: ${line.text}`);
      const speakFallback = () => {
        if (generation !== commentaryPlaybackGeneration.current) return;
        if (!("speechSynthesis" in window)) { globalThis.setTimeout(playNext, 10); return; }
        const utterance = new SpeechSynthesisUtterance(line.text);
        utterance.lang = "bn-BD";
        utterance.volume = commentaryVolumeRef.current;
        const voices = window.speechSynthesis.getVoices();
        const voice = voices.find((item) => item.lang.toLowerCase().startsWith("bn-bd"))
          ?? voices.find((item) => item.lang.toLowerCase().startsWith("bn-in"));
        if (voice) utterance.voice = voice;
        utterance.onend = playNext;
        utterance.onerror = playNext;
        window.speechSynthesis.speak(utterance);
      };
      if (line.audioBase64) {
        const audio = new Audio(`data:${line.audioMimeType ?? "audio/mpeg"};base64,${line.audioBase64}`);
        commentaryAudio.current = audio;
        audio.volume = commentaryVolumeRef.current;
        let fallbackStarted = false;
        const fallbackOnce = () => {
          if (fallbackStarted || generation !== commentaryPlaybackGeneration.current) return;
          fallbackStarted = true;
          audio.pause();
          speakFallback();
        };
        audio.onended = playNext;
        audio.onerror = fallbackOnce;
        void audio.play().catch(fallbackOnce);
      } else {
        speakFallback();
      }
    };
    playNext();
  }

  function prioritizeBallCommentary() {
    commentaryPriorityGeneration.current += 1;
    discussionAbort.current?.abort();
    discussionAbort.current = null;
    commentaryRequests.current.forEach((controller) => controller.abort());
    commentaryRequests.current.clear();
    clearCommentaryPlayback();
  }

  function requestCommentary(eventType: CommentaryEventType, score: { total_runs: number; wickets: number; legal_balls: number }, batterRuns = strikerStats.runs, batterBalls = strikerStats.balls, options: { topic?: string; prioritize?: boolean; force?: boolean; includeScore?: boolean } = {}): Promise<void> {
    if (!commentaryEnabledRef.current && !options.force) return Promise.resolve();
    if (options.prioritize) prioritizeBallCommentary();
    const generation = commentaryPriorityGeneration.current;
    const controller = new AbortController();
    commentaryRequests.current.add(controller);
    if (eventType === "discussion") discussionAbort.current = controller;
    setCommentaryLoadingCount((count) => count + 1);
    const payload = {
      eventType,
      includeScore: options.includeScore ?? (["over_end", "wicket", "milestone", "innings_break"].includes(eventType) || (eventType !== "discussion" && score.legal_balls > 0 && score.legal_balls % 4 === 0)),
      runs: score.total_runs - totals.total_runs,
      totalScore: score.total_runs,
      wickets: score.wickets,
      overs: overText(score.legal_balls, ballsPerOver),
      strikerName: striker?.full_name ?? "Batter",
      nonStrikerName: nonStriker?.full_name ?? "Batter",
      strikerRuns: batterRuns,
      strikerBalls: batterBalls,
      bowlerName: currentBowler?.full_name ?? "Bowler",
      bowlerFigures: bowlerStats.figures,
      battingTeam: battingTeam.name,
      bowlingTeam: bowlingTeam.name,
      target,
      crr: score.legal_balls > 0 ? (score.total_runs * ballsPerOver / score.legal_balls).toFixed(2) : "0.00",
      topic: options.topic,
      recentLines: recentLines.current.slice(-8),
    };
    if (eventType === "discussion") isPrefetchingRef.current = true;
    return fetch("/api/commentary", { method: "POST", headers: { "Content-Type": "application/json" }, body: JSON.stringify(payload), signal: controller.signal })
      .then(async (response) => {
        if (!response.ok) throw new Error("Commentary unavailable");
        const result = await response.json() as { lines?: CommentaryLine[] } & Partial<CommentaryDiagnostics>;
        if (generation !== commentaryPriorityGeneration.current || (!commentaryEnabledRef.current && !options.force)) return;
        if (result.scriptEngine && result.ttsEngine) setCommentaryDiagnostics({ scriptEngine: result.scriptEngine, ttsEngine: result.ttsEngine, debugError: result.debugError });
        if (Array.isArray(result.lines)) {
          recentLines.current.push(...result.lines.map((line) => line.text));
          recentLines.current = recentLines.current.slice(-8);
          queueCommentary(result.lines, eventType);
        }
      })
      .catch((requestError: unknown) => {
        if (eventType === "discussion" && !(requestError instanceof DOMException && requestError.name === "AbortError")) {
          if (prefetchRetryTimer.current) clearTimeout(prefetchRetryTimer.current);
          prefetchRetryTimer.current = setTimeout(() => { isPrefetchingRef.current = false; if (commentaryEnabledRef.current) startDiscussionRef.current(); }, 2000);
        }
        if (!(requestError instanceof DOMException && requestError.name === "AbortError") && generation === commentaryPriorityGeneration.current) setCommentaryLatest("ধারাভাষ্য তৈরি করা যায়নি, একটু পরে আবার চেষ্টা করুন।");
      })
      .finally(() => {
        if (eventType === "discussion") isPrefetchingRef.current = false;
        commentaryRequests.current.delete(controller);
        if (discussionAbort.current === controller) discussionAbort.current = null;
        setCommentaryLoadingCount((count) => Math.max(0, count - 1));
      });
  }

  function testCommentaryVoice() {
    void requestCommentary("discussion", totals, strikerStats.runs, strikerStats.balls, { topic: "মাঠের পরিবেশ ও ক্রিকেট ধারাভাষ্যের কণ্ঠ পরীক্ষা", prioritize: true, force: true });
  }

  useEffect(() => {
    if (!showStudio) return;
    let cancelled = false;
    void createClient().from("overlay_configs").select("active_graphic, theme, show_career_runs, show_career_wickets").eq("match_id", match.id).maybeSingle()
      .then(({ data, error: loadError }) => {
        if (cancelled) return;
        if (loadError) setOverlayError(loadError.message);
        else {
          setActiveGraphic((data?.active_graphic as OverlayGraphicMode | null) ?? "none");
          setOverlayTheme(overlayThemes.find((theme) => theme.id === data?.theme)?.id ?? "broadcast_blue");
          setShowCareerRuns(data?.show_career_runs === true);
          setShowCareerWickets(data?.show_career_wickets === true);
        }
      });
    return () => { cancelled = true; };
  }, [showStudio, match.id]);

  const teams = [teamA, teamB];
  const battingTeam = teams.find((team) => team.id === innings.batting_team_id) ?? teamA;
  const bowlingTeam = teams.find((team) => team.id === innings.bowling_team_id) ?? teamB;
  const battingPlayers = battingTeam.players.filter((player) => player.is_playing_xi);
  const bowlingPlayers = bowlingTeam.players.filter((player) => player.is_playing_xi);
  const orderedEvents = activeEvents(events);
  const ballsPerOver = Math.max(match.balls_per_over ?? 6, 1);
  const rules = match.rules_config ?? {};
  const totals = calculateTotals(events);
  const overs = overText(totals.legal_balls, ballsPerOver);
  const crr = totals.legal_balls > 0 ? (totals.total_runs * ballsPerOver / totals.legal_balls).toFixed(2) : "0.00";
  const target = innings.target_runs;
  const runsNeeded = target !== null ? Math.max(target - totals.total_runs, 0) : null;
  const ballsRemaining = Math.max(match.total_overs * ballsPerOver - totals.legal_balls, 0);
  const rrr = target !== null && ballsRemaining > 0 ? ((runsNeeded ?? 0) * ballsPerOver / ballsRemaining).toFixed(2) : "—";
  const isFreeHit = currentFreeHit(events, rules.free_hit_on_nb === true);
  const currentOverNumber = Math.floor(totals.legal_balls / ballsPerOver) + 1;
  const currentOverEvents = orderedEvents.filter((event) => event.over_number === currentOverNumber);
  const isMatchComplete = match.status === "completed";
  const isInningsComplete = innings.is_completed;
  const striker = battingPlayers.find((player) => player.id === innings.striker_id);
  const nonStriker = battingPlayers.find((player) => player.id === innings.non_striker_id);
  const currentBowler = bowlingPlayers.find((player) => player.id === innings.current_bowler_id);
  const strikerStats = innings.striker_id ? batterFigures(events, innings.striker_id) : { runs: 0, balls: 0 };
  const nonStrikerStats = innings.non_striker_id ? batterFigures(events, innings.non_striker_id) : { runs: 0, balls: 0 };
  const bowlerStats = innings.current_bowler_id ? bowlerFigures(events, innings.current_bowler_id, ballsPerOver) : { figures: `0.0-0-0-0` };
  const projected = totals.legal_balls > 0 ? Math.round(totals.total_runs * match.total_overs * ballsPerOver / totals.legal_balls) : 0;
  const activePickerTeam = activePickerRole === "bowler" ? bowlingTeam : battingTeam;
  const activePickerPlayerList = [...(activePickerTeam?.players ?? [])].sort((a, b) => Number(b.is_playing_xi) - Number(a.is_playing_xi));
  const activePickerDisabledId = activePickerRole === "striker" ? innings.non_striker_id : activePickerRole === "non_striker" ? innings.striker_id : null;

  async function persistLineup(field: "striker_id" | "non_striker_id" | "current_bowler_id", value: string): Promise<boolean> {
    if (!canControl) return false;
    setError("");
    setNotice("");
    const nextValue = value || null;
    const { error: updateError } = await createClient().from("innings").update({ [field]: nextValue }).eq("id", innings.id);
    if (updateError) {
      setError(updateError.message);
      return false;
    }
    setInnings((current) => ({ ...current, [field]: nextValue }));
    return true;
  }

  async function saveDelivery(input: EventInput) {
    if (!canControl) return;
    if (!innings.striker_id || !innings.non_striker_id || !innings.current_bowler_id) {
      setError("Choose a striker, non-striker, and current bowler before scoring.");
      return;
    }
    if (innings.striker_id === innings.non_striker_id) {
      setError("Striker and non-striker must be different players.");
      return;
    }

    setBusy(true);
    setError("");
    setNotice("");
    try {
      const sequence = Math.max(0, ...events.map((event) => event.ball_sequence)) + 1;
      const legalBefore = totals.legal_balls;
      const isLegal = input.isLegal ?? true;
      const eventData = {
        match_id: match.id,
        innings_id: innings.id,
        ball_sequence: sequence,
        over_number: Math.floor(legalBefore / ballsPerOver) + 1,
        ball_in_over: legalBefore % ballsPerOver + 1,
        striker_id: innings.striker_id,
        non_striker_id: innings.non_striker_id,
        bowler_id: innings.current_bowler_id,
        runs_off_bat: input.runsOffBat ?? 0,
        extra_runs: input.extraRuns ?? 0,
        extra_type: input.extraType ?? null,
        is_legal_delivery: isLegal,
        is_free_hit: isFreeHit,
        is_wicket: input.isWicket ?? false,
        dismissal_type: input.dismissalType ?? null,
        dismissed_player_id: input.dismissedPlayerId ?? null,
        fielder_id: input.fielderId ?? null,
        commentary: null,
        is_deleted: false,
      };
      const { data: inserted, error: insertError } = await createClient()
        .from("ball_events")
        .insert(eventData)
        .select("*")
        .single();
      if (insertError) throw insertError;

      const savedEvent = inserted as unknown as ScorerEvent;
      const nextEvents = [...events, savedEvent];
      setEvents(nextEvents);
      const nextTotals = calculateTotals(nextEvents);
      const rotationRuns = (input.runsOffBat ?? 0)
        + ((input.extraType === "bye" || input.extraType === "leg_bye") ? (input.extraRuns ?? 0) : 0);
      const oddRuns = rotationRuns % 2 === 1;
      const overEnded = isLegal && nextTotals.legal_balls > 0 && nextTotals.legal_balls % ballsPerOver === 0;
      const batterAfterBall = batterFigures(nextEvents, innings.striker_id);
      const reachedMilestone = [50, 100].some((milestone) => strikerStats.runs < milestone && batterAfterBall.runs >= milestone);
      const commentaryEvent: CommentaryEventType = input.isWicket ? "wicket"
        : reachedMilestone ? "milestone"
          : input.extraType === "wide" ? "wide"
            : input.extraType === "no_ball" ? "noball"
              : (input.runsOffBat ?? 0) === 6 ? "six"
                : (input.runsOffBat ?? 0) === 4 ? "four"
                  : (input.runsOffBat ?? 0) === 0 ? "dot" : "run";
      const deliveryCommentary = requestCommentary(commentaryEvent, nextTotals, batterAfterBall.runs, batterAfterBall.balls, {
        prioritize: true,
        includeScore: ["wicket", "milestone"].includes(commentaryEvent) || (!overEnded && isLegal && nextTotals.legal_balls % 4 === 0),
      });
      if (overEnded) void deliveryCommentary.then(() => requestCommentary("over_end", nextTotals, batterAfterBall.runs, batterAfterBall.balls, { includeScore: true }));
      let nextStriker: string | null = innings.striker_id;
      let nextNonStriker: string | null = innings.non_striker_id;
      if (oddRuns) [nextStriker, nextNonStriker] = [nextNonStriker, nextStriker];

      if (input.isWicket && input.dismissedPlayerId) {
        if (input.dismissedPlayerId === nextStriker) nextStriker = input.nextBatterId ?? null;
        else if (input.dismissedPlayerId === nextNonStriker) nextNonStriker = input.nextBatterId ?? null;
      }
      if (overEnded) [nextStriker, nextNonStriker] = [nextNonStriker, nextStriker];

      const nextInnings: Partial<ScorerInnings> = {
        total_runs: nextTotals.total_runs,
        wickets: nextTotals.wickets,
        legal_balls: nextTotals.legal_balls,
        extras: nextTotals.extras,
        striker_id: nextStriker,
        non_striker_id: nextNonStriker,
      };
      const { error: inningsError } = await createClient().from("innings").update(nextInnings).eq("id", innings.id);
      if (inningsError) throw inningsError;
      setInnings((current) => ({ ...current, ...nextInnings }));
      setShowWicketPanel(false);
      setDismissedPlayerId("");
      setFielderId("");
      setIncomingPlayerId("");

      let matchFinished = false;
      if (innings.innings_number === 2 && innings.target_runs !== null) {
        const chased = nextTotals.total_runs >= innings.target_runs;
        const allOut = battingPlayers.length >= 2 && nextTotals.wickets >= battingPlayers.length - 1;
        const oversFinished = nextTotals.legal_balls >= match.total_overs * ballsPerOver;
        if (chased || allOut || oversFinished) {
          await finishMatch(nextTotals, battingTeam, bowlingTeam, chased, { ...innings, ...nextInnings });
          matchFinished = true;
        }
      }
      if (overEnded && !matchFinished) {
        setActivePickerRole("bowler");
      }

      router.refresh();
    } catch (saveError) {
      setError(getError(saveError));
    } finally {
      setBusy(false);
    }
  }

  async function finishMatch(score: ReturnType<typeof calculateTotals>, batting: ScorerTeam, bowling: ScorerTeam, chased: boolean, currentInnings: ScorerInnings) {
    if (!canControl) return;
    const tied = !chased && currentInnings.target_runs !== null && score.total_runs === currentInnings.target_runs - 1;
    const winnerTeamId = chased ? batting.id : tied ? null : bowling.id;
    const winnerName = chased ? batting.name : bowling.name;
    const summary = tied ? "Match tied" : `${winnerName} won the match`;

    const { error: inningsError } = await createClient().from("innings").update({ is_completed: true }).eq("id", currentInnings.id);
    if (inningsError) throw inningsError;
    const { error: matchError } = await createClient().from("matches").update({
      status: "completed",
      winner_team_id: winnerTeamId,
      result_summary: summary,
    }).eq("id", match.id);
    if (matchError) throw matchError;

    setInnings((current) => ({ ...current, is_completed: true }));
    setMatch((current) => ({ ...current, status: "completed", winner_team_id: winnerTeamId, result_summary: summary }));
    setNotice(summary);
  }

  async function undoLastBall() {
    if (!canControl) return;
    const last = [...orderedEvents].reverse()[0];
    if (!last) return;
    setBusy(true);
    setError("");
    setNotice("");
    try {
      const { error: deleteError } = await createClient().from("ball_events").update({ is_deleted: true }).eq("id", last.id);
      if (deleteError) throw deleteError;

      const remainingEvents = events.map((event) => event.id === last.id ? { ...event, is_deleted: true } : event);
      setEvents(remainingEvents);
      const nextTotals = calculateTotals(remainingEvents);
      const reopenMatch = match.status === "completed";
      const inningPatch: Partial<ScorerInnings> = {
        total_runs: nextTotals.total_runs,
        wickets: nextTotals.wickets,
        legal_balls: nextTotals.legal_balls,
        extras: nextTotals.extras,
        striker_id: last.striker_id,
        non_striker_id: last.non_striker_id,
        current_bowler_id: last.bowler_id,
        is_completed: false,
      };
      const { error: inningsError } = await createClient().from("innings").update(inningPatch).eq("id", innings.id);
      if (inningsError) throw inningsError;
      if (reopenMatch) {
        const { error: matchError } = await createClient().from("matches").update({ status: "live", winner_team_id: null, result_summary: null }).eq("id", match.id);
        if (matchError) throw matchError;
        setMatch((current) => ({ ...current, status: "live", winner_team_id: null, result_summary: null }));
      }
      setInnings((current) => ({ ...current, ...inningPatch }));
    } catch (undoError) {
      setError(getError(undoError));
    } finally {
      setBusy(false);
    }
  }

  async function endFirstInnings() {
    if (!canControl) return;
    setBusy(true);
    setError("");
    try {
      const supabase = createClient();
      const nextInnings = {
        match_id: match.id,
        innings_number: 2,
        batting_team_id: innings.bowling_team_id,
        bowling_team_id: innings.batting_team_id,
        target_runs: totals.total_runs + 1,
        total_runs: 0,
        wickets: 0,
        legal_balls: 0,
        extras: { wides: 0, no_balls: 0, byes: 0, leg_byes: 0 },
        is_completed: false,
      };
      const { error: completeError } = await supabase.from("innings").update({ is_completed: true }).eq("id", innings.id);
      if (completeError) throw completeError;
      const { data, error: insertError } = await supabase.from("innings").upsert(nextInnings, { onConflict: "match_id,innings_number" }).select("*").single();
      if (insertError) throw insertError;
      void requestCommentary("innings_break", totals, strikerStats.runs, strikerStats.balls, { prioritize: true, includeScore: true });
      setInnings(data as unknown as ScorerInnings);
      setEvents([]);
      setError("");
      setNotice(`Innings 2 started. ${shortTeam(bowlingTeam)} need ${totals.total_runs + 1} runs to win.`);
      router.refresh();
    } catch (endError) {
      setError(getError(endError));
    } finally {
      setBusy(false);
    }
  }

  async function endMatchManually() {
    if (!canControl) return;
    setBusy(true);
    setError("");
    try {
      await finishMatch(totals, battingTeam, bowlingTeam, target !== null && totals.total_runs >= target, innings);
      setShowStudio(false);
      router.refresh();
    } catch (finishError) {
      setError(getError(finishError));
    } finally {
      setBusy(false);
    }
  }

  async function swapStrike() {
    if (!canControl) return;
    if (!innings.striker_id || !innings.non_striker_id) return;
    setBusy(true);
    setError("");
    try {
      const { error: updateError } = await createClient().from("innings").update({
        striker_id: innings.non_striker_id,
        non_striker_id: innings.striker_id,
      }).eq("id", innings.id);
      if (updateError) throw updateError;
      setInnings((current) => ({ ...current, striker_id: innings.non_striker_id, non_striker_id: innings.striker_id }));
    } catch (swapError) {
      setError(getError(swapError));
    } finally {
      setBusy(false);
    }
  }

  async function copyOverlayUrl() {
    const overlayUrl = `${window.location.origin}/overlay/${match.id}`;
    try {
      await navigator.clipboard.writeText(overlayUrl);
      setCopied(true);
      window.setTimeout(() => setCopied(false), 1800);
    } catch {
      setError(`Copy this overlay URL: ${overlayUrl}`);
    }
  }

  async function saveOverlayConfig(values: { active_graphic?: OverlayGraphicMode; theme?: OverlayTheme; show_career_runs?: boolean; show_career_wickets?: boolean; test_event?: OverlayTestEvent; test_event_ts?: number; speed_kph?: number; speed_event_ts?: number; graphic_request?: string; graphic_request_ts?: number }) {
    if (!canControl) return;
    setOverlayBusy(true);
    setOverlayError("");
    try {
      const { error: saveError } = await createClient().from("overlay_configs").upsert({
        match_id: match.id,
        ...values,
        updated_at: new Date().toISOString(),
      }, { onConflict: "match_id" });
      if (saveError) throw saveError;
      if (values.active_graphic) setActiveGraphic(values.active_graphic);
      if (values.theme) setOverlayTheme(values.theme);
      if (values.show_career_runs !== undefined) setShowCareerRuns(values.show_career_runs);
      if (values.show_career_wickets !== undefined) setShowCareerWickets(values.show_career_wickets);
    } catch (saveError) {
      setOverlayError(getError(saveError));
    } finally {
      setOverlayBusy(false);
    }
  }

  function toggleOverlayGraphic(mode: Exclude<OverlayGraphicMode, "none">) {
    const next = activeGraphic === mode ? "none" : mode;
    void saveOverlayConfig({ active_graphic: next });
  }

  function triggerTestGraphic(event: OverlayTestEvent) {
    void saveOverlayConfig({ test_event: event, test_event_ts: Date.now() });
  }

  function triggerSpeed(speed: number) {
    setSelectedSpeed(speed);
    void saveOverlayConfig({ speed_kph: speed, speed_event_ts: Date.now() });
  }

  function triggerBroadcastGraphic(key: string) {
    const next = selectedGraphic === key ? "clear" : key;
    setSelectedGraphic(next === "clear" ? null : key);
    void saveOverlayConfig({ graphic_request: next, graphic_request_ts: Date.now() });
  }

  async function openScoreboard() {
    setShowScoreboard(true);
    if (scoreboard.length) return;
    setScoreboardBusy(true);
    try {
      const client = createClient();
      const { data: inningsRows, error: inningsError } = await client.from("innings").select("*").eq("match_id", match.id).order("innings_number", { ascending: true });
      if (inningsError) throw inningsError;
      const rows = await Promise.all((inningsRows ?? []).map(async (row) => {
        const { data: ballRows, error: ballError } = await client.from("ball_events").select("*").eq("innings_id", row.id).order("ball_sequence", { ascending: true });
        if (ballError) throw ballError;
        return { innings: row as unknown as ScorerInnings, events: (ballRows ?? []) as unknown as ScorerEvent[] };
      }));
      setScoreboard(rows);
    } catch (loadError) {
      setOverlayError(getError(loadError));
    } finally {
      setScoreboardBusy(false);
    }
  }

  function exportDesignedPdf() {
    const escapeHtml = (value: string) => value.replace(/[&<>"']/g, (char) => ({ "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;", "'": "&#39;" })[char] ?? char);
    const inningsCards = scoreboard.map(({ innings: score, events: rawEvents }) => {
      const balls = activeEvents(rawEvents);
      const battingSide = teams.find((team) => team.id === score.batting_team_id) ?? teamA;
      const battingRows = Array.from(new Set(balls.map((ball) => ball.striker_id))).map((playerId) => {
        const player = teams.flatMap((team) => team.players).find((entry) => entry.id === playerId);
        const faced = balls.filter((ball) => ball.striker_id === playerId && ball.extra_type !== "wide");
        const dismissal = balls.find((ball) => ball.is_wicket && ball.dismissed_player_id === playerId);
        const runs = faced.reduce((sum, ball) => sum + ball.runs_off_bat, 0);
        const fours = faced.filter((ball) => ball.runs_off_bat === 4).length;
        const sixes = faced.filter((ball) => ball.runs_off_bat === 6).length;
        return `<tr><td>${escapeHtml(player?.full_name ?? "Batter")}</td><td>${dismissal ? escapeHtml(dismissal.dismissal_type?.replaceAll("_", " ") ?? "out") : "not out"}</td><td>${runs}</td><td>${faced.length}</td><td>${fours}</td><td>${sixes}</td><td>${faced.length ? (runs * 100 / faced.length).toFixed(1) : "0.0"}</td></tr>`;
      }).join("");
      const bowlingRows = Array.from(new Set(balls.map((ball) => ball.bowler_id))).map((playerId) => {
        const player = teams.flatMap((team) => team.players).find((entry) => entry.id === playerId);
        const figures = detailedBowlerFigures(balls, playerId, ballsPerOver);
        return { name: player?.full_name ?? "Bowler", ...figures };
      }).sort((a, b) => b.wickets - a.wickets || a.runs - b.runs);
      const bowlingTable = bowlingRows.map((bowler) => `<tr><td>${escapeHtml(bowler.name)}</td><td>${overText(bowler.legalBalls, ballsPerOver)}</td><td>${bowler.maidens}</td><td>${bowler.runs}</td><td>${bowler.wickets}</td><td>${bowler.economy}</td></tr>`).join("");
      const topBowler = bowlingRows[0];
      const fall = balls.filter((ball) => ball.is_wicket).map((ball, index) => `${index + 1} — ${ball.over_number}.${ball.ball_in_over}, ${balls.slice(0, balls.indexOf(ball) + 1).reduce((sum, item) => sum + item.runs_off_bat + item.extra_runs, 0)}`).join(" · ") || "No wickets";
      const extras = balls.reduce((sum, ball) => sum + ball.extra_runs, 0);
      return `<section class="innings"><h2>INNINGS ${score.innings_number} · ${escapeHtml(battingSide.name)}</h2><table><thead><tr><th>Batter</th><th>Dismissal</th><th>R</th><th>B</th><th>4s</th><th>6s</th><th>SR</th></tr></thead><tbody>${battingRows}</tbody></table><h3>Bowling</h3><table><thead><tr><th>Bowler</th><th>Overs</th><th>Maidens</th><th>Runs</th><th>Wickets</th><th>Economy</th></tr></thead><tbody>${bowlingTable}</tbody></table><p>Top bowling performer · <b>${escapeHtml(topBowler?.name ?? "—")}</b>${topBowler ? ` · ${topBowler.wickets}/${topBowler.runs} · Econ ${topBowler.economy}` : ""}</p><p>Extras <b>${extras}</b> · Overs <b>${overText(score.legal_balls, ballsPerOver)}</b> · Total <b>${score.total_runs}/${score.wickets}</b></p><p>Fall of wickets · ${escapeHtml(fall)}</p></section>`;
    }).join("");
    const win = window.open("", "_blank");
    if (!win) { setOverlayError("Allow pop-ups to print or save the match summary as PDF."); return; }
    const matchDate = match.match_date ? new Date(match.match_date).toLocaleDateString() : new Date().toLocaleDateString();
    win.document.write(`<!doctype html><html><head><title>JamCric · ${escapeHtml(match.venue ?? "Match Summary")}</title><style>@page{size:A4;margin:14mm}*{box-sizing:border-box}body{margin:0;background:#eef2ff;color:#101a35;font:14px Arial,sans-serif;-webkit-print-color-adjust:exact;print-color-adjust:exact}.hero{padding:24px 28px;color:#fff;background:linear-gradient(120deg,#153a9a,#071347);border-bottom:8px solid #f59e0b}.hero small{letter-spacing:.2em;color:#fde68a}.hero h1{margin:10px 0;font-size:28px}.hero p{margin:0;color:#dbeafe}.result{margin:18px 0;padding:14px;text-align:center;color:#211000;background:linear-gradient(90deg,#fbbf24,#fb923c);font-size:20px;font-weight:900;text-transform:uppercase}.innings{margin-top:18px;padding:18px;background:white;border:1px solid #cbd5e1;border-radius:12px;break-inside:avoid}.innings h2{margin:0 0 12px;color:#173c98;font-size:18px}table{width:100%;border-collapse:collapse}th{padding:8px;background:#e7edff;text-align:left;color:#23396b}td{padding:8px;border-bottom:1px solid #e2e8f0}p{line-height:1.6}.foot{margin-top:22px;padding:12px;color:#475569;border-top:1px solid #cbd5e1}</style></head><body><header class="hero"><small>JAMCRIC · CHAMPIONSHIP ROYAL & SAFFRON</small><h1>${escapeHtml(teamA.name)} vs ${escapeHtml(teamB.name)}</h1><p>${escapeHtml(match.venue || "Venue not set")} · ${matchDate}</p></header><div class="result">${escapeHtml(match.result_summary || "Match Summary")}</div>${inningsCards}<footer class="foot">Your Cricket. Your Score. Your Game.</footer><script>window.onload=()=>window.print()</script></body></html>`);
    win.document.close();
  }

  function openActivePicker(role: "striker" | "non_striker" | "bowler") {
    if (!canControl) return;
    setActivePickerRole(role);
    setError("");
  }

  async function selectActivePlayer(role: "striker" | "non_striker" | "bowler", player: ScorerPlayer) {
    if (!canControl) return;
    if (role !== "bowler" && player.id === activePickerDisabledId) {
      setError("Striker and non-striker must be different players.");
      return;
    }
    const team = role === "bowler" ? bowlingTeam : battingTeam;
    if (!player.is_playing_xi && !(await toggleMatchPlayer(team.id, player.id))) return;
    const field = role === "striker" ? "striker_id" : role === "non_striker" ? "non_striker_id" : "current_bowler_id";
    if (await persistLineup(field, player.id)) setActivePickerRole(null);
  }

  async function addActivePickerPlayer(name: string, role: "striker" | "non_striker" | "bowler"): Promise<boolean> {
    if (!canControl || !name.trim()) return false;
    const team = role === "bowler" ? bowlingTeam : battingTeam;
    const field = role === "striker" ? "striker_id" : role === "non_striker" ? "non_striker_id" : "current_bowler_id";
    setBusy(true);
    setError("");
    setNotice("");
    try {
      const supabase = createClient();
      const { data: playerRow, error: playerError } = await supabase.from("players").insert({
        full_name: name.trim(),
        jersey_number: null,
        playing_role: role === "bowler" ? "Bowler" : "Batter",
        batting_style: "Right-hand bat",
        created_by: userId,
      }).select("id, full_name, player_code, jersey_number, avatar_url, batting_style, bowling_style, playing_role").single();
      if (playerError) throw playerError;

      const { error: teamPlayerError } = await supabase.from("team_players").insert({ team_id: team.id, player_id: playerRow.id, is_captain: false });
      if (teamPlayerError) {
        await supabase.from("players").delete().eq("id", playerRow.id);
        throw teamPlayerError;
      }

      const hadMatchRows = team.players.some((player) => player.has_match_row);
      const matchSquadRows = hadMatchRows
        ? [{ match_id: match.id, team_id: team.id, player_id: playerRow.id, is_playing_xi: true }]
        : [
          ...team.players.map((player) => ({ match_id: match.id, team_id: team.id, player_id: player.id, is_playing_xi: player.is_playing_xi })),
          { match_id: match.id, team_id: team.id, player_id: playerRow.id, is_playing_xi: true },
        ];
      const { error: matchPlayerError } = await supabase.from("match_squads").insert(matchSquadRows);
      if (matchPlayerError) {
        await supabase.from("team_players").delete().eq("team_id", team.id).eq("player_id", playerRow.id);
        await supabase.from("players").delete().eq("id", playerRow.id);
        throw matchPlayerError;
      }

      const newPlayer: ScorerPlayer = { ...playerRow, is_playing_xi: true, has_match_row: true };
      updateLocalTeam(team.id, (players) => [...players.map((player) => hadMatchRows ? player : { ...player, has_match_row: true }), newPlayer].sort((a, b) => {
        const aJersey = a.jersey_number ?? Number.MAX_SAFE_INTEGER;
        const bJersey = b.jersey_number ?? Number.MAX_SAFE_INTEGER;
        return aJersey - bJersey || a.full_name.localeCompare(b.full_name);
      }));

      if (!(await persistLineup(field, newPlayer.id))) return false;
      setNotice(`${newPlayer.full_name} added to ${team.name} and selected.`);
      setActivePickerRole(null);
      return true;
    } catch (addError) {
      setError(getError(addError));
      return false;
    } finally {
      setBusy(false);
    }
  }

  async function toggleMatchPlayer(teamId: string, playerId: string): Promise<boolean> {
    if (!canControl) return false;
    const team = teamId === teamA.id ? teamA : teamB;
    const player = team.players.find((item) => item.id === playerId);
    if (!player) return false;
    const nextSelected = !player.is_playing_xi;
    setBusy(true);
    setError("");
    try {
      const supabase = createClient();
      const hasAnyRows = team.players.some((item) => item.has_match_row);
      if (!hasAnyRows) {
        const rows = team.players.map((item) => ({
          match_id: match.id,
          team_id: teamId,
          player_id: item.id,
          is_playing_xi: item.id === playerId ? nextSelected : item.is_playing_xi,
        }));
        const { error: insertError } = await supabase.from("match_squads").insert(rows);
        if (insertError) throw insertError;
        updateLocalTeam(teamId, (players) => players.map((item) => ({ ...item, is_playing_xi: item.id === playerId ? nextSelected : item.is_playing_xi, has_match_row: true })));
      } else if (player.has_match_row) {
        const { error: updateError } = await supabase.from("match_squads").update({ is_playing_xi: nextSelected }).eq("match_id", match.id).eq("team_id", teamId).eq("player_id", playerId);
        if (updateError) throw updateError;
        updateLocalTeam(teamId, (players) => players.map((item) => item.id === playerId ? { ...item, is_playing_xi: nextSelected } : item));
      } else {
        const { error: insertError } = await supabase.from("match_squads").insert({ match_id: match.id, team_id: teamId, player_id: playerId, is_playing_xi: nextSelected });
        if (insertError) throw insertError;
        updateLocalTeam(teamId, (players) => players.map((item) => item.id === playerId ? { ...item, is_playing_xi: nextSelected, has_match_row: true } : item));
      }

      if (!nextSelected) {
        if (innings.striker_id === playerId) await persistLineup("striker_id", "");
        if (innings.non_striker_id === playerId) await persistLineup("non_striker_id", "");
        if (innings.current_bowler_id === playerId) await persistLineup("current_bowler_id", "");
      }
      return true;
    } catch (toggleError) {
      setError(getError(toggleError));
      return false;
    } finally {
      setBusy(false);
    }
  }

  function updateLocalTeam(teamId: string, update: (players: ScorerPlayer[]) => ScorerPlayer[]) {
    if (teamId === teamA.id) setTeamA((current) => ({ ...current, players: update(current.players) }));
    else setTeamB((current) => ({ ...current, players: update(current.players) }));
  }

  async function quickAddPlayer(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    if (!canControl) return;
    if (!quickAddName.trim()) return;
    setBusy(true);
    setError("");
    setNotice("");
    const team = quickAddTeamId === teamA.id ? teamA : teamB;
    try {
      const supabase = createClient();
      const { data: playerRow, error: playerError } = await supabase.from("players").insert({
        full_name: quickAddName.trim(),
        jersey_number: quickAddJersey.trim() ? Number(quickAddJersey) : null,
        playing_role: "Batter",
        batting_style: "Right-hand bat",
        created_by: userId,
      }).select("id, full_name, player_code, jersey_number, avatar_url, batting_style, bowling_style, playing_role").single();
      if (playerError) throw playerError;

      const { error: teamPlayerError } = await supabase.from("team_players").insert({ team_id: team.id, player_id: playerRow.id, is_captain: false });
      if (teamPlayerError) {
        await supabase.from("players").delete().eq("id", playerRow.id);
        throw teamPlayerError;
      }
      const hadMatchRows = team.players.some((player) => player.has_match_row);
      const matchSquadRows = hadMatchRows
        ? [{ match_id: match.id, team_id: team.id, player_id: playerRow.id, is_playing_xi: true }]
        : [
          ...team.players.map((player) => ({ match_id: match.id, team_id: team.id, player_id: player.id, is_playing_xi: player.is_playing_xi })),
          { match_id: match.id, team_id: team.id, player_id: playerRow.id, is_playing_xi: true },
        ];
      const { error: matchPlayerError } = await supabase.from("match_squads").insert(matchSquadRows);
      if (matchPlayerError) {
        await supabase.from("team_players").delete().eq("team_id", team.id).eq("player_id", playerRow.id);
        await supabase.from("players").delete().eq("id", playerRow.id);
        throw matchPlayerError;
      }

      const newPlayer: ScorerPlayer = { ...playerRow, is_playing_xi: true, has_match_row: true };
      updateLocalTeam(team.id, (players) => [...players.map((player) => hadMatchRows ? player : { ...player, has_match_row: true }), newPlayer].sort((a, b) => {
        const aJersey = a.jersey_number ?? Number.MAX_SAFE_INTEGER;
        const bJersey = b.jersey_number ?? Number.MAX_SAFE_INTEGER;
        return aJersey - bJersey || a.full_name.localeCompare(b.full_name);
      }));
      setQuickAddName("");
      setQuickAddJersey("");
      setNotice(`${newPlayer.full_name} added to ${team.name} and selected for the Playing XI.`);
    } catch (addError) {
      setError(getError(addError));
    } finally {
      setBusy(false);
    }
  }

  const extrasCount = totals.extras.wides + totals.extras.no_balls + totals.extras.byes + totals.extras.leg_byes;
  const inningsOverLimit = totals.legal_balls >= match.total_overs * ballsPerOver;
  const battingAllOut = battingPlayers.length >= 2 && totals.wickets >= battingPlayers.length - 1;
  const targetReached = target !== null && totals.total_runs >= target;
  const canScore = canControl && !busy && !isMatchComplete && !isInningsComplete && !inningsOverLimit && !battingAllOut && !targetReached;
  const activeMatch = !isMatchComplete && !isInningsComplete && !inningsOverLimit && !battingAllOut && !targetReached;
  const startDiscussionRef = useRef<() => void>(() => undefined);
  startDiscussionRef.current = () => {
    if (isPrefetchingRef.current || !commentaryEnabledRef.current || !activeMatch) return;
    isPrefetchingRef.current = true;
    const topic = commentaryTopics[discussionTopicIndex.current % commentaryTopics.length]!;
    discussionTopicIndex.current += 1;
    void requestCommentary("discussion", totals, strikerStats.runs, strikerStats.balls, { topic });
  };

  useEffect(() => {
    if (commentaryEnabled && activeMatch && commentaryPending <= 1 && commentaryLoadingCount === 0) startDiscussionRef.current();
  }, [commentaryEnabled, activeMatch, commentaryPending, commentaryLoadingCount]);

  function toggleCommentary() {
    if (commentaryEnabled) {
      commentaryEnabledRef.current = false;
      commentaryPriorityGeneration.current += 1;
      commentaryRequests.current.forEach((controller) => controller.abort());
      commentaryRequests.current.clear();
      discussionAbort.current = null;
      clearCommentaryPlayback();
    } else {
      commentaryEnabledRef.current = true;
    }
    setCommentaryEnabled((enabled) => !enabled);
  }

  return (
    <main className="mx-auto min-h-[calc(100dvh-6rem)] max-w-lg space-y-3 pb-4">
      <header className="flex min-h-14 items-center gap-2">
        <Link href="/matches" aria-label="Back to matches" className="flex h-10 w-10 shrink-0 items-center justify-center rounded-xl border border-white/10 bg-[#111a2b] text-lg text-slate-200">←</Link>
        <div className="min-w-0 flex-1 text-center">
          <p className="truncate text-sm font-bold text-white">{teamA.name} <span className="text-slate-500">vs</span> {teamB.name}</p>
          <p className="mt-0.5 flex items-center justify-center gap-1 text-[10px] font-bold uppercase tracking-wide text-emerald-300"><span className={`h-1.5 w-1.5 rounded-full ${busy ? "animate-pulse bg-amber-300" : "bg-emerald-400"}`} />{busy ? "Saving" : "Saved"}</p>
        </div>
        {canControl ? <div className="relative shrink-0">
          <button type="button" aria-label="More match actions" aria-expanded={showTopMenu} onClick={() => setShowTopMenu((open) => !open)} className="flex h-10 w-10 items-center justify-center rounded-xl border border-white/10 bg-[#111a2b] text-xl text-slate-200">···</button>
          {showTopMenu && <div className="absolute right-0 top-12 z-40 w-56 rounded-xl border border-white/10 bg-[#111a2b] p-1.5 shadow-xl"><button type="button" onClick={() => { void copyOverlayUrl(); setShowTopMenu(false); }} className="min-h-10 w-full rounded-lg px-3 text-left text-sm font-medium text-slate-200 hover:bg-white/5">Copy OBS Overlay URL</button><button type="button" onClick={() => { setShowStudio(true); setShowTopMenu(false); }} className="min-h-10 w-full rounded-lg px-3 text-left text-sm font-medium text-slate-200 hover:bg-white/5">Manage Squad / Studio</button>{innings.innings_number === 1 && <button type="button" onClick={() => { void endFirstInnings(); setShowTopMenu(false); }} className="min-h-10 w-full rounded-lg px-3 text-left text-sm font-medium text-amber-200 hover:bg-white/5">End 1st Innings</button>}{innings.innings_number === 2 && !isMatchComplete && <button type="button" onClick={() => { void endMatchManually(); setShowTopMenu(false); }} className="min-h-10 w-full rounded-lg px-3 text-left text-sm font-medium text-rose-200 hover:bg-white/5">End Match</button>}<div className="my-1 border-t border-white/10"/><button type="button" onClick={() => { setShowDeleteMatch(true); setShowTopMenu(false); }} className="min-h-10 w-full rounded-lg px-3 text-left text-sm font-bold text-rose-300 hover:bg-rose-400/10">Delete Match</button></div>}
        </div> : <Link href={`/overlay/${match.id}`} target="_blank" className="shrink-0 rounded-lg border border-white/10 px-3 py-2 text-xs font-bold text-slate-300">Open Overlay</Link>}
      </header>

      {canControl && <MatchDeleteDialog matchId={match.id} open={showDeleteMatch} onClose={() => setShowDeleteMatch(false)} onDeleted={() => router.push("/matches")} />}

      {!canControl && <aside role="status" className="rounded-xl border border-amber-300/20 bg-amber-300/[0.07] px-4 py-3 text-sm font-semibold text-amber-100">View Only — Only the match creator can control scoring. <Link href={`/overlay/${match.id}`} target="_blank" className="ml-1 underline underline-offset-2">Open public overlay</Link></aside>}

      <section className="overflow-hidden rounded-2xl border border-emerald-300/20 bg-gradient-to-br from-[#065F46] via-[#087c5e] to-[#10B981] p-4 text-white shadow-lg shadow-emerald-950/30 sm:p-5">
        <div className="flex items-center justify-between gap-3">
          <p className="flex items-center gap-2 text-xs font-black uppercase tracking-wide"><span className="h-2 w-2 rounded-full bg-white" />{shortTeam(battingTeam)} batting</p>
          <p className="text-[10px] font-black uppercase tracking-[0.14em] text-emerald-50/80">{innings.innings_number === 1 ? "1st Innings" : "2nd Innings"}</p>
        </div>
        <div className="mt-4 flex items-end justify-between gap-3">
          <p className="text-6xl font-black leading-none tracking-tight sm:text-7xl">{totals.total_runs}<span className="mx-1 text-emerald-100/50">/</span>{totals.wickets}</p>
          <div className="pb-1 text-right"><p className="text-[10px] font-bold uppercase tracking-wide text-emerald-50/70">Overs</p><p className="mt-0.5 text-lg font-black">{overs} <span className="text-sm font-semibold text-emerald-50/75">of {match.total_overs}</span></p></div>
        </div>
        <div className="mt-4 grid grid-cols-3 divide-x divide-white/20 rounded-xl bg-black/10 py-2.5 text-center">
          <div><p className="text-[9px] font-bold uppercase tracking-[0.13em] text-emerald-50/65">CRR</p><p className="mt-0.5 text-sm font-black">{crr}</p></div>
          <div><p className="text-[9px] font-bold uppercase tracking-[0.13em] text-emerald-50/65">{target !== null ? "Target" : "Projected"}</p><p className="mt-0.5 text-sm font-black">{target !== null ? target : projected}</p></div>
          <div><p className="text-[9px] font-bold uppercase tracking-[0.13em] text-emerald-50/65">Extras</p><p className="mt-0.5 text-sm font-black">{extrasCount}</p></div>
        </div>
        {target !== null && <p className="mt-2 text-center text-[11px] font-semibold text-emerald-50/80">Need {runsNeeded} from {ballsRemaining} balls · RRR {rrr}</p>}
        <div className="mt-4 flex items-center justify-between gap-2"><span className="text-[10px] font-black uppercase tracking-[0.14em] text-emerald-50/75">This Over</span><div className="flex min-w-0 flex-1 justify-end gap-1.5">{Array.from({ length: Math.max(ballsPerOver, currentOverEvents.length) }, (_, index) => { const event = currentOverEvents[index]; return <span key={event?.id ?? `empty-${index}`} className={`flex h-8 min-w-8 items-center justify-center rounded-full border px-1 text-[10px] font-black ${event ? event.is_wicket ? "border-red-200/70 bg-red-500/80" : event.extra_type ? "border-amber-100/70 bg-amber-400/80 text-amber-950" : "border-white/60 bg-white/20" : "border-white/25 bg-black/10 text-white/45"}`}>{event ? eventLabel(event) : "•"}</span>; })}</div></div>
        {isFreeHit && <div className="mt-3 text-center text-[10px] font-black uppercase tracking-[0.16em] text-amber-200">Free Hit</div>}
        {match.result_summary && <p className="mt-3 text-center text-sm font-black text-amber-100">{match.result_summary}</p>}
      </section>

      {canControl && <section className="rounded-xl border border-emerald-300/20 bg-[#111a2b] p-3" aria-label="AI Live Commentary">
        <div className="flex items-center justify-between gap-3">
          <div><p className="text-[10px] font-black uppercase tracking-[0.14em] text-emerald-300">AI Live Commentary</p><p className="mt-0.5 text-[10px] text-slate-500">{commentaryPending ? `${commentaryPending} line${commentaryPending === 1 ? "" : "s"} in queue` : "বাংলা · Host + Expert"}</p></div>
          <button type="button" role="switch" aria-checked={commentaryEnabled} onClick={toggleCommentary} className={`min-h-9 rounded-lg border px-3 text-xs font-black transition ${commentaryEnabled ? "border-emerald-300/40 bg-emerald-400/15 text-emerald-200" : "border-white/10 bg-white/[0.03] text-slate-400"}`}>{commentaryEnabled ? "ON" : "OFF"}</button>
        </div>
        <div className="mt-3 flex items-center gap-3">
          <label className="flex min-w-0 flex-1 items-center gap-2 text-[10px] font-semibold text-slate-400">Volume<input aria-label="Commentary volume" type="range" min="0" max="1" step="0.05" value={commentaryVolume} onChange={(event) => { const volume = Number(event.target.value); setCommentaryVolume(volume); commentaryVolumeRef.current = volume; if (commentaryAudio.current) commentaryAudio.current.volume = volume; }} className="min-w-0 flex-1 accent-emerald-400"/><span className="w-8 text-right tabular-nums">{Math.round(commentaryVolume * 100)}%</span></label>
          <button type="button" onClick={testCommentaryVoice} className="min-h-9 shrink-0 rounded-lg border border-amber-300/20 bg-amber-300/[0.08] px-3 text-[10px] font-black text-amber-100">Test Voice</button>
        </div>
        <p aria-live="polite" className="mt-3 min-h-10 rounded-lg border border-white/[0.06] bg-[#0B1120] px-3 py-2 text-xs leading-5 text-slate-300">{commentaryLatest || "Latest commentary will appear here when enabled."}</p>
        {commentaryDiagnostics && <div className="mt-1.5 text-[9px] text-slate-500">Script: {commentaryDiagnostics.scriptEngine} • Voice: {commentaryDiagnostics.ttsEngine}</div>}
        {commentaryDiagnostics?.debugError && <p className="mt-1 text-[9px] leading-4 text-amber-300">{commentaryDiagnostics.debugError}</p>}
      </section>}

      <section className="overflow-hidden rounded-2xl border border-white/10 bg-[#111a2b]">
        <PlayerRow label="Striker" player={striker} subtitle="On strike" figures={`${strikerStats.runs} (${strikerStats.balls})`} icon="⚡" onClick={() => openActivePicker("striker")} interactive={canControl} trailing={canControl ? <button type="button" disabled={!innings.striker_id || !innings.non_striker_id || busy} onClick={(event) => { event.stopPropagation(); void swapStrike(); }} className="rounded-lg border border-emerald-400/20 px-2.5 py-1.5 text-[10px] font-black text-emerald-300 disabled:opacity-40">Swap ⇅</button> : undefined} />
        <PlayerRow label="Non-Striker" player={nonStriker} subtitle="At the other end" figures={`${nonStrikerStats.runs} (${nonStrikerStats.balls})`} icon="🏏" onClick={() => openActivePicker("non_striker")} interactive={canControl} />
        <PlayerRow label="Bowler" player={currentBowler} subtitle={canControl ? "Tap to change" : "Current bowler"} figures={bowlerStats.figures} icon="●" onClick={() => openActivePicker("bowler")} interactive={canControl} last />
      </section>

      <section className={`${canControl ? "" : "hidden"} rounded-2xl border border-white/10 bg-[#111a2b] p-3 sm:p-4`}>
        <div className="mb-2 flex items-center justify-between px-1"><h2 className="text-xs font-black uppercase tracking-[0.15em] text-slate-300">Score Ball</h2><span className="text-[10px] font-semibold text-slate-500">{busy ? "Saving…" : `${currentOverNumber}${currentOverEvents.filter((event) => event.is_legal_delivery).length + 1} ball`}</span></div>
        <div className="grid grid-cols-5 gap-2">
          {([{ runs: 1, text: "1", label: "RUN" }, { runs: 2, text: "2", label: "RUNS" }, { runs: 3, text: "3", label: "RUNS" }, { runs: 4, text: "4", label: "FOUR" }, { runs: 6, text: "6", label: "SIX" }] as const).map((item) => <RunKey key={item.runs} {...item} tone="orange" disabled={!canScore || !innings.striker_id || !innings.non_striker_id || !innings.current_bowler_id} onClick={() => void saveDelivery({ runsOffBat: item.runs })} />)}
        </div>
        <div className="mt-2 grid grid-cols-5 gap-2">
          <button type="button" disabled={!canScore || !innings.striker_id || !innings.non_striker_id || !innings.current_bowler_id} onClick={() => void saveDelivery({ extraType: "leg_bye", extraRuns: otherExtraRuns })} className="min-h-[3.7rem] rounded-xl border border-amber-300/20 bg-amber-400/[0.08] text-center text-xs font-black text-amber-200 disabled:opacity-40">LB<span className="mt-0.5 block text-[8px] font-bold opacity-70">LEG BYE</span></button>
          <button type="button" disabled={!canScore || !innings.striker_id || !innings.non_striker_id || !innings.current_bowler_id} onClick={() => void saveDelivery({ extraType: "bye", extraRuns: otherExtraRuns })} className="min-h-[3.7rem] rounded-xl border border-amber-300/20 bg-amber-400/[0.08] text-center text-xs font-black text-amber-200 disabled:opacity-40">Bye<span className="mt-0.5 block text-[8px] font-bold opacity-70">+{otherExtraRuns}</span></button>
          <button type="button" disabled={!canScore || !innings.striker_id || !innings.non_striker_id || !innings.current_bowler_id} onClick={() => void saveDelivery({ extraType: "wide", extraRuns: Number(rules.wide_runs ?? 1), isLegal: false })} className="min-h-[3.7rem] rounded-xl border border-amber-300/20 bg-amber-400/[0.08] text-center text-xs font-black text-amber-200 disabled:opacity-40">Wide<span className="mt-0.5 block text-[8px] font-bold opacity-70">+{Number(rules.wide_runs ?? 1)}</span></button>
          <button type="button" disabled={!canScore || !innings.striker_id || !innings.non_striker_id || !innings.current_bowler_id} onClick={() => void saveDelivery({ runsOffBat: noBallBatRuns, extraType: "no_ball", extraRuns: Number(rules.no_ball_runs ?? 1), isLegal: false })} className="min-h-[3.7rem] rounded-xl border border-amber-300/20 bg-amber-400/[0.08] text-center text-xs font-black text-amber-200 disabled:opacity-40">NB<span className="mt-0.5 block text-[8px] font-bold opacity-70">+{Number(rules.no_ball_runs ?? 1)}</span></button>
          <RunKey runs={0} text="•" label="DOT" tone="orange" disabled={!canScore || !innings.striker_id || !innings.non_striker_id || !innings.current_bowler_id} onClick={() => void saveDelivery({ runsOffBat: 0 })} />
        </div>
        <div className="mt-2 flex items-center gap-2">
          <label className="flex min-h-10 flex-1 items-center gap-2 rounded-lg border border-white/10 bg-[#0B1120] px-2 text-[10px] font-semibold text-slate-500">Extras<select aria-label="Extra run amount" value={otherExtraRuns} onChange={(event) => setOtherExtraRuns(Number(event.target.value))} className="min-w-0 flex-1 bg-transparent text-xs text-slate-200">{[1, 2, 3, 4, 5, 6].map((run) => <option key={run} value={run}>{run} run(s)</option>)}</select><select aria-label="No-ball batter runs" value={noBallBatRuns} onChange={(event) => setNoBallBatRuns(Number(event.target.value))} className="min-w-0 flex-1 bg-transparent text-xs text-slate-200"><option value={0}>NB bat 0</option>{[1, 2, 3, 4, 5, 6].map((run) => <option key={run} value={run}>NB bat {run}</option>)}</select></label>
        </div>
        <div className="mt-2 grid grid-cols-[1fr_1fr_1.3fr] gap-2">
          <button type="button" onClick={() => setShowStudio(true)} className="min-h-12 rounded-xl border border-amber-400/30 bg-amber-400/[0.12] text-xs font-black text-amber-100">More · Studio</button>
          <button type="button" disabled={busy || orderedEvents.length === 0} onClick={() => void undoLastBall()} className="min-h-12 rounded-xl border border-white/10 bg-[#0B1120] text-xs font-black text-slate-200 disabled:opacity-40">↩ Undo</button>
          <button type="button" disabled={!canScore || !innings.striker_id || !innings.non_striker_id || !innings.current_bowler_id} onClick={() => { setDismissedPlayerId(innings.striker_id ?? ""); setIncomingPlayerId(""); setShowWicketPanel(true); }} className="min-h-12 rounded-xl bg-rose-600 text-sm font-black text-white transition hover:bg-rose-500 disabled:opacity-40">OUT</button>
        </div>
        <div className="mt-3 rounded-xl border border-white/10 bg-[#0B1120] p-3">
          <p className="mb-2 text-[10px] font-black uppercase tracking-[0.14em] text-slate-400">Ball speed</p>
          <div className="flex flex-wrap gap-2">{[80, 100, 115, 120, 130, 140].map((speed) => <button key={speed} type="button" disabled={!canControl || overlayBusy} aria-pressed={selectedSpeed === speed} onClick={() => triggerSpeed(speed)} className={`rounded-full border px-3 py-2 text-xs font-black transition ${selectedSpeed === speed ? "border-amber-300 bg-amber-300 text-[#111827]" : "border-amber-300/25 bg-amber-300/[0.07] text-amber-100 hover:bg-amber-300/15"}`}>{speed} KPH</button>)}</div>
          <div className="mt-3 grid grid-cols-3 gap-2"><button type="button" disabled={!innings.striker_id || !innings.non_striker_id || busy} onClick={() => void swapStrike()} className="min-h-10 rounded-lg border border-emerald-400/20 text-[10px] font-black text-emerald-200 disabled:opacity-40">Swap Strike ⇅</button><button type="button" onClick={() => openActivePicker("bowler")} className="min-h-10 rounded-lg border border-white/10 text-[10px] font-black text-slate-200">Change Bowler</button><Link href="/rankings" className="flex min-h-10 items-center justify-center rounded-lg border border-amber-300/20 text-[10px] font-black text-amber-100">Rankings ↗</Link></div>
        </div>
        <div className="mt-3 rounded-xl border border-white/10 bg-[#0B1120] p-3">
          <p className="mb-2 text-[10px] font-black uppercase tracking-[0.14em] text-slate-400">Theme 3 quick graphics</p>
          <div className="flex flex-wrap gap-2">{[{ key: "striker", label: "Striker Batsman" }, { key: "non_striker", label: "Non-Striker Batsman" }, { key: "bowler", label: "Bowler" }, { key: "Toss", label: "Toss" }, { key: "Need Run", label: "Need Run" }, { key: "Current Run Rate", label: "Current Run Rate" }, { key: "Required Run Rate", label: "Required Run Rate" }, { key: "Partnership", label: "Partnership" }, { key: "Scorecard", label: "Scorecard" }, { key: "Batting Score", label: "Batting Score" }, { key: "Bowling Score", label: "Bowling Score" }, { key: "Match Summary", label: "Match Summary" }, { key: "Team Squads", label: "Team Squads" }, { key: "team_a_squad", label: `${shortTeam(teamA)} Squad` }, { key: "team_b_squad", label: `${shortTeam(teamB)} Squad` }, { key: "Two Team Comparison", label: "Two Team Comparison" }, { key: "Dismissal Summary", label: "Dismissal Summary" }].map(({ key, label }) => <button key={key} type="button" disabled={!canControl || overlayBusy} aria-pressed={selectedGraphic === key} onClick={() => triggerBroadcastGraphic(key)} className={`rounded-lg border px-3 py-2 text-[11px] font-bold transition ${selectedGraphic === key ? "border-amber-300/60 bg-amber-300/15 text-amber-100" : "border-white/10 text-slate-300 hover:border-white/20 hover:bg-white/5"}`}>{label}</button>)}</div>
        </div>
        {targetReached || inningsOverLimit || battingAllOut || isInningsComplete || isMatchComplete ? <p className="mt-3 rounded-lg border border-amber-400/20 bg-amber-400/[0.06] px-3 py-2 text-center text-xs font-semibold text-amber-100">{isMatchComplete ? match.result_summary || "Match completed." : targetReached ? "Target reached — match completed." : inningsOverLimit ? "All allotted overs are complete." : battingAllOut ? "The batting side is all out." : "This innings is complete."}</p> : null}
      </section>

      {canControl && showWicketPanel && <WicketPanel battingPlayers={battingPlayers} bowlingPlayers={bowlingPlayers} strikerId={innings.striker_id ?? ""} nonStrikerId={innings.non_striker_id ?? ""} dismissedPlayerId={dismissedPlayerId} onDismissedChange={setDismissedPlayerId} dismissalType={dismissalType} onDismissalTypeChange={setDismissalType} fielderId={fielderId} onFielderChange={setFielderId} incomingPlayerId={incomingPlayerId} onIncomingChange={setIncomingPlayerId} onCancel={() => setShowWicketPanel(false)} onConfirm={() => void saveDelivery({ isWicket: true, dismissalType, dismissedPlayerId, fielderId: fielderId || null, nextBatterId: incomingPlayerId || null })} isFreeHit={isFreeHit} busy={busy} />}

      {canControl && activePickerRole && activePickerTeam && <ScorerPlayerPicker team={activePickerTeam} players={activePickerPlayerList} selectedId={activePickerRole === "striker" ? innings.striker_id ?? "" : activePickerRole === "non_striker" ? innings.non_striker_id ?? "" : innings.current_bowler_id ?? ""} disabledId={activePickerDisabledId ?? ""} busy={busy} onClose={() => setActivePickerRole(null)} onChoose={(player) => void selectActivePlayer(activePickerRole, player)} onAdd={(name) => addActivePickerPlayer(name, activePickerRole)} />}

      {canControl && showStudio && <div className="fixed inset-0 z-[60] flex items-center justify-center overflow-y-auto bg-black/70 p-2 sm:p-4" onMouseDown={(event) => { if (event.target === event.currentTarget) setShowStudio(false); }}><section className="relative flex min-h-[260px] w-full max-w-2xl max-h-[92dvh] flex-col overflow-hidden rounded-2xl border border-slate-700 bg-slate-900 p-4 shadow-2xl sm:p-5"><header className="mb-4 flex shrink-0 items-center justify-between"><div><p className="text-[10px] font-black uppercase tracking-[0.15em] text-emerald-300">Quick controls</p><h2 className="mt-1 text-lg font-bold text-white">Studio &amp; Squad</h2></div><button type="button" onClick={() => setShowStudio(false)} className="flex h-9 w-9 items-center justify-center rounded-lg border border-white/10 text-slate-300">×</button></header><div className="min-h-[180px] flex-1 overflow-y-auto overscroll-contain [-webkit-overflow-scrolling:touch]">
        <div className="mb-4 grid gap-2 sm:grid-cols-3"><button type="button" onClick={() => void copyOverlayUrl()} className="min-h-11 rounded-lg border border-emerald-400/20 bg-emerald-400/[0.07] px-3 text-sm font-bold text-emerald-200">{copied ? "Copied OBS / PRISM URL" : "Copy PRISM / OBS Overlay Link"}</button><button type="button" onClick={() => void openScoreboard()} className="min-h-11 rounded-lg border border-amber-300/30 bg-amber-300/[0.08] px-3 text-sm font-bold text-amber-100">Scoreboard</button><Link href={`/overlay/${match.id}`} target="_blank" className="flex min-h-11 items-center justify-center rounded-lg border border-white/10 px-3 text-sm font-semibold text-slate-200">Preview Overlay</Link></div>
        <section className="mb-4 rounded-2xl border border-white/10 bg-[#111a2b] p-4"><div className="flex items-center justify-between"><div><p className="text-[10px] font-black uppercase tracking-[0.14em] text-amber-300">Broadcast graphics</p><h3 className="mt-1 font-bold text-white">On-air graphic</h3></div>{overlayBusy && <span className="text-xs text-slate-400">Saving…</span>}</div><div className="mt-3 rounded-xl border border-emerald-300/15 bg-[#0B1120] p-3"><p className="mb-2 text-[10px] font-black uppercase tracking-[0.14em] text-slate-400">Broadcast Overlay Theme</p><div role="group" aria-label="Broadcast Overlay Theme" className="grid grid-cols-2 gap-2">{overlayThemes.map(({ id }) => <button key={id} type="button" disabled={overlayBusy} aria-pressed={overlayTheme === id} onClick={() => void saveOverlayConfig({ theme: id })} className={`min-h-11 rounded-lg border px-2 text-xs font-bold transition disabled:opacity-50 ${overlayTheme === id ? "border-emerald-300/60 bg-emerald-400/15 text-emerald-200 shadow-[0_0_18px_rgba(16,185,129,0.12)]" : "border-white/10 text-slate-300 hover:bg-white/[0.04]"}`}>{overlayThemeLabels[id]}</button>)}</div></div><div className="mt-3 rounded-xl border border-amber-300/15 bg-[#0B1120] p-3"><p className="mb-2 text-[10px] font-black uppercase tracking-wide text-amber-200/70">Career stats on live overlay</p><div className="grid grid-cols-2 gap-2">{([{ key: "show_career_runs", label: "Show Career Runs", enabled: showCareerRuns }, { key: "show_career_wickets", label: "Show Career Wickets", enabled: showCareerWickets }] as const).map(({ key, label, enabled }) => <button key={key} type="button" disabled={overlayBusy} aria-pressed={enabled} onClick={() => void saveOverlayConfig({ [key]: !enabled })} className={`min-h-10 rounded-lg border px-3 text-xs font-black transition disabled:opacity-50 ${enabled ? "border-amber-300/60 bg-amber-300/15 text-amber-100 shadow-[0_0_16px_rgba(245,158,11,.12)]" : "border-white/10 bg-white/[0.02] text-slate-400 hover:border-amber-300/30 hover:text-amber-100"}`}>{label} · {enabled ? "ON" : "OFF"}</button>)}</div></div><div className="mt-3 grid gap-2 sm:grid-cols-3">{([{ mode: "vs_card", label: "Show VS Match Card" }, { mode: "team_a_squad", label: `Show ${shortTeam(teamA)} Squad` }, { mode: "team_b_squad", label: `Show ${shortTeam(teamB)} Squad` }] as const).map(({ mode, label }) => <button key={mode} type="button" disabled={overlayBusy} aria-pressed={activeGraphic === mode} onClick={() => toggleOverlayGraphic(mode)} className={`min-h-11 rounded-lg border px-3 text-xs font-bold transition disabled:opacity-50 ${activeGraphic === mode ? "border-emerald-300/50 bg-emerald-400/15 text-emerald-200" : "border-white/10 text-slate-300 hover:bg-white/[0.04]"}`}>{label}{activeGraphic === mode ? " · ON" : ""}</button>)}</div><div className="mt-4 border-t border-white/[0.07] pt-3"><p className="mb-2 text-[10px] font-black uppercase tracking-wide text-slate-400">Test overlay effects</p><div className="grid grid-cols-3 gap-2">{([{ event: "FOUR", label: "Test 4" }, { event: "SIX", label: "Test 6" }, { event: "WICKET", label: "Test Wicket" }] as const).map(({ event, label }) => <button key={event} type="button" disabled={overlayBusy} onClick={() => triggerTestGraphic(event)} className="min-h-10 rounded-lg border border-amber-300/20 bg-amber-400/[0.07] text-xs font-black text-amber-200 disabled:opacity-50">{label}</button>)}</div></div>{overlayError && <p role="alert" className="mt-3 rounded-lg border border-rose-400/20 bg-rose-400/[0.08] px-3 py-2 text-xs text-rose-200">{overlayError}</p>}</section>
        <ManageSquad teamA={teamA} teamB={teamB} quickAddTeamId={quickAddTeamId} onQuickAddTeamChange={setQuickAddTeamId} name={quickAddName} onNameChange={setQuickAddName} jersey={quickAddJersey} onJerseyChange={setQuickAddJersey} onToggle={(teamId, playerId) => void toggleMatchPlayer(teamId, playerId)} onAdd={quickAddPlayer} busy={busy} /><div className="mt-4 grid gap-2 sm:grid-cols-2">{innings.innings_number === 1 && !isInningsComplete && <button type="button" disabled={busy} onClick={() => void endFirstInnings()} className="min-h-11 rounded-lg border border-amber-400/20 text-sm font-bold text-amber-200 disabled:opacity-50">End 1st Innings &amp; Set Target</button>}{innings.innings_number === 2 && !isMatchComplete && <button type="button" disabled={busy} onClick={() => void endMatchManually()} className="min-h-11 rounded-lg border border-rose-400/20 text-sm font-bold text-rose-200 disabled:opacity-50">End Match</button>}</div></div></section></div>}

      {showScoreboard && <div className="fixed inset-0 z-[80] overflow-y-auto bg-[#020617]/95 p-3 sm:p-8"><section className="mx-auto max-w-6xl overflow-hidden rounded-2xl border border-blue-200/20 bg-[#071347] shadow-2xl"><header className="flex flex-wrap items-center justify-between gap-3 border-b-4 border-amber-400 bg-gradient-to-r from-[#1848cc] to-[#071347] p-5"><div><p className="text-[10px] font-black tracking-[.22em] text-amber-200">JAMCRIC · ROYAL &amp; SAFFRON</p><h2 className="mt-1 text-2xl font-black text-white">{teamA.name} <span className="text-amber-300">vs</span> {teamB.name}</h2><p className="mt-1 text-xs text-blue-100">{match.venue || "Venue not set"} · {match.cricket_format}</p></div><div className="flex gap-2"><button type="button" onClick={exportDesignedPdf} disabled={scoreboardBusy || !scoreboard.length} className="rounded-lg bg-amber-400 px-4 py-2 text-sm font-black text-[#211000] disabled:opacity-50">Export Designed PDF</button><button type="button" onClick={() => setShowScoreboard(false)} className="h-10 w-10 rounded-lg border border-white/20 text-xl text-white">×</button></div></header><nav className="flex gap-2 border-b border-white/10 p-3"><button type="button" onClick={() => setScoreboardTab("scoreboard")} className={`rounded-lg px-4 py-2 text-sm font-bold ${scoreboardTab === "scoreboard" ? "bg-white text-blue-950" : "text-blue-100 hover:bg-white/10"}`}>Scoreboard</button><button type="button" onClick={() => setScoreboardTab("overs")} className={`rounded-lg px-4 py-2 text-sm font-bold ${scoreboardTab === "overs" ? "bg-white text-blue-950" : "text-blue-100 hover:bg-white/10"}`}>Overs</button></nav>{scoreboardBusy ? <p className="p-8 text-center text-blue-100">Loading both innings…</p> : !scoreboard.length ? <p className="p-8 text-center text-blue-100">No innings data available.</p> : <div className="space-y-5 p-4 sm:p-6">{scoreboard.map(({ innings: score, events: eventRows }) => { const balls = activeEvents(eventRows); const side = teams.find((team) => team.id === score.batting_team_id) ?? teamA; const batterIds = Array.from(new Set(balls.map((ball) => ball.striker_id))); const extras = balls.reduce((sum, ball) => sum + ball.extra_runs, 0); const falls = balls.filter((ball) => ball.is_wicket); return <article key={score.id} className="overflow-hidden rounded-xl border border-blue-200/20 bg-white text-slate-900"><header className="flex items-center justify-between bg-[#11329e] px-4 py-3 text-white"><h3 className="font-black">{score.innings_number}{score.innings_number === 1 ? "ST" : "ND"} INNINGS · {side.name}</h3><b className="text-xl tabular-nums">{score.total_runs}/{score.wickets}</b></header>{scoreboardTab === "scoreboard" ? <><div className="overflow-x-auto"><table className="w-full min-w-[620px] text-left text-xs"><thead className="bg-blue-50 uppercase text-blue-900"><tr>{["Batter", "Dismissal", "R", "B", "4s", "6s", "SR"].map((label) => <th key={label} className="px-3 py-2">{label}</th>)}</tr></thead><tbody>{batterIds.map((playerId) => { const player = teams.flatMap((entry) => entry.players).find((entry) => entry.id === playerId); const faced = balls.filter((ball) => ball.striker_id === playerId && ball.extra_type !== "wide"); const r = faced.reduce((sum, ball) => sum + ball.runs_off_bat, 0); const dismissal = balls.find((ball) => ball.is_wicket && ball.dismissed_player_id === playerId); return <tr key={playerId} className="border-t border-slate-200"><td className="px-3 py-2 font-bold">{player ? <Link href={`/players/${encodeURIComponent(player.player_code)}`} className="text-blue-950 hover:text-amber-700 hover:underline">{player.full_name}</Link> : "Batter"}</td><td className="px-3 py-2 capitalize text-slate-500">{dismissal?.dismissal_type?.replaceAll("_", " ") ?? "not out"}</td><td className="px-3 py-2 font-black">{r}</td><td className="px-3 py-2">{faced.length}</td><td className="px-3 py-2">{faced.filter((ball) => ball.runs_off_bat === 4).length}</td><td className="px-3 py-2">{faced.filter((ball) => ball.runs_off_bat === 6).length}</td><td className="px-3 py-2">{faced.length ? (r * 100 / faced.length).toFixed(1) : "0.0"}</td></tr>; })}</tbody></table></div><h4 className="border-t border-slate-200 px-4 pt-3 text-xs font-black uppercase tracking-wider text-blue-900">Bowling</h4><div className="overflow-x-auto"><table className="w-full min-w-[620px] text-left text-xs"><thead className="bg-blue-50 uppercase text-blue-900"><tr>{["Bowler", "Overs", "Maidens", "Runs", "Wickets", "Economy"].map((label) => <th key={label} className="px-3 py-2">{label}</th>)}</tr></thead><tbody>{Array.from(new Set(balls.map((ball) => ball.bowler_id))).map((playerId) => { const player = teams.flatMap((entry) => entry.players).find((entry) => entry.id === playerId); const figures = detailedBowlerFigures(balls, playerId, ballsPerOver); return <tr key={playerId} className="border-t border-slate-200"><td className="px-3 py-2 font-bold">{player ? <Link href={`/players/${encodeURIComponent(player.player_code)}`} className="text-blue-950 hover:text-amber-700 hover:underline">{player.full_name}</Link> : "Bowler"}</td><td className="px-3 py-2">{overText(figures.legalBalls, ballsPerOver)}</td><td className="px-3 py-2">{figures.maidens}</td><td className="px-3 py-2">{figures.runs}</td><td className="px-3 py-2">{figures.wickets}</td><td className="px-3 py-2">{figures.economy}</td></tr>; })}</tbody></table></div><p className="border-t border-slate-200 px-4 py-3 text-xs text-slate-600">Extras <b>{extras}</b> · Overs <b>{overText(score.legal_balls, ballsPerOver)}</b> · Fall of wickets: {falls.length ? falls.map((ball, index) => `${index + 1} (${ball.over_number}.${ball.ball_in_over})`).join(" · ") : "—"}</p></> : <div className="grid gap-3 p-4 sm:grid-cols-2">{Array.from(new Set(balls.map((ball) => ball.over_number))).map((over) => { const overBalls = balls.filter((ball) => ball.over_number === over); const total = overBalls.reduce((sum, ball) => sum + ball.runs_off_bat + ball.extra_runs, 0); return <section key={over} className="rounded-lg border border-slate-200 p-3"><div className="mb-2 flex justify-between font-black text-blue-950"><span>Ov {over}</span><span>{total} runs</span></div><div className="flex flex-wrap gap-1.5">{overBalls.map((ball) => { const label = ball.is_wicket ? "OUT" : ball.extra_type === "wide" ? "WD" : ball.extra_type === "no_ball" ? "NB" : String(ball.runs_off_bat); const style = ball.is_wicket ? "bg-rose-600 text-white" : ball.runs_off_bat === 4 ? "bg-orange-400 text-slate-950" : ball.runs_off_bat === 6 ? "bg-sky-500 text-white" : "bg-slate-100 text-slate-800"; return <span key={ball.id} className={`grid h-8 min-w-8 place-items-center rounded-md px-2 text-xs font-black ${style}`}>{label}</span>; })}</div></section>; })}</div>}</article>; })}</div>}{scoreboardTab === "scoreboard" && scoreboard.map(({ innings: summaryInnings, events: summaryRows }) => { const summaryBalls = activeEvents(summaryRows); const ids = Array.from(new Set(summaryBalls.map((ball) => ball.bowler_id))); const bestId = ids.sort((a, b) => { const aFigures = detailedBowlerFigures(summaryBalls, a, ballsPerOver); const bFigures = detailedBowlerFigures(summaryBalls, b, ballsPerOver); return bFigures.wickets - aFigures.wickets || aFigures.runs - bFigures.runs; })[0]; if (!bestId) return null; const bestPlayer = teams.flatMap((team) => team.players).find((player) => player.id === bestId); const bestFigures = detailedBowlerFigures(summaryBalls, bestId, ballsPerOver); return <p key={`top-bowler-${summaryInnings.id}`} className="mx-4 rounded-lg border border-amber-300/25 bg-amber-300/10 px-4 py-3 text-sm text-amber-100"><b>Top bowling performer · Innings {summaryInnings.innings_number}:</b> {bestPlayer?.full_name ?? "Bowler"} · {bestFigures.wickets}/{bestFigures.runs} · Econ {bestFigures.economy}</p>; })}<div className="border-t border-white/10 px-5 py-3 text-right text-xs text-blue-200">Match result · {match.result_summary || "In progress"}</div></section></div>}

      {error && <p role="alert" className="fixed bottom-2 left-2 right-2 z-[90] mx-auto max-w-lg rounded-xl border border-rose-400/20 bg-[#3b1015] px-4 py-3 text-sm leading-5 text-rose-100 shadow-xl">{error}</p>}
      {notice && <p role="status" className="fixed bottom-2 left-2 right-2 z-[90] mx-auto max-w-lg rounded-xl border border-emerald-400/20 bg-[#063b2e] px-4 py-3 text-sm leading-5 text-emerald-100 shadow-xl">{notice}</p>}
    </main>
  );
}

function PlayerRow({ label, player, subtitle, figures, icon, onClick, trailing, interactive = true, last = false }: { label: string; player: ScorerPlayer | undefined; subtitle: string; figures: string; icon: string; onClick: () => void; trailing?: ReactNode; interactive?: boolean; last?: boolean }) {
  const playerInfo = <><span className={`flex h-9 w-9 shrink-0 items-center justify-center rounded-xl ${label === "Bowler" ? "bg-indigo-400/10 text-indigo-300" : "bg-emerald-400/10 text-emerald-300"}`}>{icon}</span><span className="min-w-0 flex-1"><span className="flex items-center gap-1 text-[9px] font-black uppercase tracking-[0.14em] text-slate-500">{label}{label === "Striker" && <span className="text-emerald-300">*</span>}</span><span className={`mt-0.5 block truncate text-sm font-bold ${player ? "text-white" : "text-slate-500"}`}>{player?.full_name ?? "—"}</span><span className="mt-0.5 block text-[10px] text-slate-500">{player ? subtitle : "No player selected"}</span></span></>;
  return <div className={`flex items-center gap-2 px-3 ${last ? "" : "border-b border-white/[0.07]"}`}>{interactive ? <button type="button" onClick={onClick} className="flex min-h-[4.35rem] min-w-0 flex-1 items-center gap-3 text-left">{playerInfo}</button> : <div className="flex min-h-[4.35rem] min-w-0 flex-1 items-center gap-3 text-left">{playerInfo}</div>}<span className="shrink-0 text-right"><span className="block text-sm font-black text-slate-100">{figures}</span><span className="block text-[9px] uppercase tracking-wide text-slate-500">{label === "Bowler" ? "O-M-R-W" : "Runs (Balls)"}</span></span>{interactive ? trailing : null}</div>;
}

function RunKey({ runs, text, label, tone = "default", disabled, onClick }: { runs: number; text: string; label: string; tone?: "default" | "emerald" | "indigo" | "orange"; disabled: boolean; onClick: () => void }) {
  const toneClass = tone === "orange" ? "border-orange-300/50 bg-orange-500 text-[#231005] shadow-[0_4px_14px_rgba(249,115,22,.16)]" : tone === "emerald" ? "border-emerald-400/30 bg-[#10B981] text-[#052016]" : tone === "indigo" ? "border-indigo-300/30 bg-indigo-600 text-white" : "border-white/10 bg-[#0B1120] text-white";
  return <button type="button" disabled={disabled} onClick={onClick} aria-label={`${runs} runs, ${label.toLowerCase()}`} className={`min-h-[4.1rem] rounded-xl border transition active:scale-[0.98] disabled:cursor-not-allowed disabled:opacity-40 ${toneClass}`}><span className="block text-2xl font-black leading-none">{text}</span><span className="mt-1 block text-[8px] font-black tracking-[0.12em] opacity-70">{label}</span></button>;
}

function ScorerPlayerPicker({ team, players, selectedId, disabledId, busy, onClose, onChoose, onAdd }: { team: ScorerTeam; players: ScorerPlayer[]; selectedId: string; disabledId: string; busy: boolean; onClose: () => void; onChoose: (player: ScorerPlayer) => void; onAdd: (name: string) => Promise<boolean> }) {
  const [adding, setAdding] = useState(false);
  const [name, setName] = useState("");
  const [addError, setAddError] = useState("");

  async function submitNewPlayer(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    if (!name.trim()) {
      setAddError("Enter a player name.");
      return;
    }
    setAddError("");
    const added = await onAdd(name);
    if (!added) setAddError("Could not add player. Check the message and try again.");
  }

  return <div className="fixed inset-0 z-[80] flex items-center justify-center overflow-y-auto bg-black/70 p-2 sm:p-4" onMouseDown={(event) => { if (event.target === event.currentTarget) onClose(); }}><section role="dialog" aria-modal="true" aria-label={`Choose a player for ${team.name}`} className="relative flex min-h-[260px] w-full max-w-md max-h-[92dvh] flex-col overflow-hidden rounded-2xl border border-slate-700 bg-slate-900 shadow-2xl"><header className="shrink-0 border-b border-white/[0.07] bg-slate-900 p-4"><div className="flex items-center justify-between"><div><p className="text-[10px] font-black uppercase tracking-wide text-emerald-300">{team.name}</p><h2 className="mt-1 font-bold text-white">Select {team.name} player</h2></div><div className="flex shrink-0 items-center gap-2"><button type="button" disabled={busy} onClick={() => { setAdding((current) => !current); setAddError(""); }} className="min-h-9 rounded-lg border border-emerald-400/30 bg-emerald-400/10 px-3 text-xs font-bold text-emerald-200 disabled:opacity-50">{adding ? "Cancel Add" : "+ Add New Player"}</button><button type="button" onClick={onClose} aria-label="Close" className="h-9 w-9 rounded-lg border border-white/10 text-slate-300">×</button></div></div>{adding && <form onSubmit={(event) => void submitNewPlayer(event)} className="mt-3 flex flex-wrap gap-2"><input autoFocus value={name} onChange={(event) => setName(event.target.value)} disabled={busy} aria-label="Player name" placeholder="Player Name" className="min-h-10 min-w-0 flex-1 rounded-lg border border-white/10 bg-[#0B1120] px-3 text-sm text-white placeholder:text-slate-500 focus:border-emerald-400/50 focus:outline-none"/><button type="submit" disabled={busy || !name.trim()} className="min-h-10 rounded-lg bg-emerald-400 px-3 text-xs font-black text-slate-950 disabled:opacity-50">{busy ? "Adding…" : "Add & Select"}</button><button type="button" disabled={busy} onClick={() => { setAdding(false); setName(""); setAddError(""); }} className="min-h-10 rounded-lg border border-white/10 px-3 text-xs font-semibold text-slate-300 disabled:opacity-50">Cancel</button>{addError && <p role="alert" className="w-full text-xs text-rose-300">{addError}</p>}</form>}</header><div className="min-h-[180px] flex-1 overflow-y-auto overscroll-contain [-webkit-overflow-scrolling:touch] p-2"><p className="px-2 py-2 text-[9px] font-black uppercase tracking-[0.14em] text-slate-500">Team squad</p>{players.length === 0 && <p className="px-2 py-5 text-sm text-slate-500">No squad players available.</p>}{players.map((player) => <button key={player.id} type="button" disabled={busy || player.id === disabledId} onClick={() => onChoose(player)} className={`flex min-h-14 w-full items-center justify-between gap-3 rounded-lg px-3 text-left transition hover:bg-white/[0.05] disabled:opacity-40 ${selectedId === player.id ? "bg-emerald-400/[0.08]" : ""}`}><span className="min-w-0"><span className="block truncate text-base font-semibold text-slate-100">{player.full_name}</span><span className="text-xs text-slate-500">{player.is_playing_xi ? "In Playing XI" : "From squad · joins XI"}</span></span>{selectedId === player.id && <span className="text-emerald-300">✓</span>}</button>)}</div></section></div>;
}

function WicketPanel({
  battingPlayers,
  bowlingPlayers,
  strikerId,
  nonStrikerId,
  dismissedPlayerId,
  onDismissedChange,
  dismissalType,
  onDismissalTypeChange,
  fielderId,
  onFielderChange,
  incomingPlayerId,
  onIncomingChange,
  onCancel,
  onConfirm,
  isFreeHit,
  busy,
}: {
  battingPlayers: ScorerPlayer[];
  bowlingPlayers: ScorerPlayer[];
  strikerId: string;
  nonStrikerId: string;
  dismissedPlayerId: string;
  onDismissedChange: (value: string) => void;
  dismissalType: DismissalType;
  onDismissalTypeChange: (value: DismissalType) => void;
  fielderId: string;
  onFielderChange: (value: string) => void;
  incomingPlayerId: string;
  onIncomingChange: (value: string) => void;
  onCancel: () => void;
  onConfirm: () => void;
  isFreeHit: boolean;
  busy: boolean;
}) {
  const dismissed = dismissedPlayerId || strikerId;
  const availableIncoming = battingPlayers.filter((player) => player.id !== strikerId && player.id !== nonStrikerId);
  const availableDismissals = isFreeHit ? ["run_out"] as DismissalType[] : dismissalTypes;

  return (
    <div className="fixed inset-0 z-[70] flex items-center justify-center overflow-y-auto bg-black/70 p-2 sm:p-4" role="presentation">
      <section role="dialog" aria-modal="true" aria-labelledby="wicket-title" className="relative flex min-h-[260px] w-full max-w-md max-h-[92dvh] flex-col overflow-hidden rounded-2xl border border-slate-700 bg-slate-900 shadow-2xl shadow-black/50">
        <header className="shrink-0 border-b border-white/10 p-5 sm:p-6">
        <p className="text-xs font-bold uppercase tracking-[0.15em] text-rose-300">Wicket</p>
        <h2 id="wicket-title" className="mt-1 text-xl font-bold text-white">Record a dismissal</h2>
        </header>
        <div className="min-h-[180px] flex-1 overflow-y-auto overscroll-contain [-webkit-overflow-scrolling:touch] p-5 sm:p-6">
        {isFreeHit && <p className="mt-3 rounded-lg border border-amber-400/20 bg-amber-400/10 px-3 py-2 text-xs text-amber-200">Free Hit: only run out is available here.</p>}
        <div className="mt-5 grid gap-4 sm:grid-cols-2">
          <label className="space-y-1.5 text-sm font-semibold text-slate-300">Dismissal Type<select value={dismissalType} onChange={(event) => onDismissalTypeChange(event.target.value as DismissalType)} className={selectClass}>{availableDismissals.map((type) => <option key={type} value={type}>{type.replaceAll("_", " ")}</option>)}</select></label>
          <label className="space-y-1.5 text-sm font-semibold text-slate-300">Dismissed Batter<select value={dismissed} onChange={(event) => onDismissedChange(event.target.value)} className={selectClass}><option value={strikerId}>Striker · {battingPlayers.find((player) => player.id === strikerId)?.full_name}</option>{nonStrikerId && <option value={nonStrikerId}>Non-Striker · {battingPlayers.find((player) => player.id === nonStrikerId)?.full_name}</option>}</select></label>
          <label className="space-y-1.5 text-sm font-semibold text-slate-300">Fielder <span className="font-normal text-slate-500">(optional)</span><select value={fielderId} onChange={(event) => onFielderChange(event.target.value)} className={selectClass}><option value="">No fielder selected</option>{bowlingPlayers.map((player) => <option key={player.id} value={player.id}>{playerLabel(player)}</option>)}</select></label>
          <label className="space-y-1.5 text-sm font-semibold text-slate-300">Next Incoming Batter<select value={incomingPlayerId} onChange={(event) => onIncomingChange(event.target.value)} className={selectClass}><option value="">{availableIncoming.length ? "Select incoming batter" : "No batter available"}</option>{availableIncoming.map((player) => <option key={player.id} value={player.id}>{playerLabel(player)}</option>)}</select></label>
        </div>
        <div className="mt-6 flex flex-col-reverse gap-2 sm:flex-row sm:justify-end"><button type="button" onClick={onCancel} className="min-h-10 rounded-lg border border-white/15 px-4 text-sm font-semibold text-slate-300">Cancel</button><button type="button" disabled={busy || !dismissed || (availableIncoming.length > 0 && !incomingPlayerId)} onClick={onConfirm} className="min-h-10 rounded-lg bg-rose-500 px-4 text-sm font-black text-white transition hover:bg-rose-400 disabled:opacity-50">Confirm Wicket</button></div></div>
      </section>
    </div>
  );
}

function ManageSquad({ teamA, teamB, quickAddTeamId, onQuickAddTeamChange, name, onNameChange, jersey, onJerseyChange, onToggle, onAdd, busy }: {
  teamA: ScorerTeam;
  teamB: ScorerTeam;
  quickAddTeamId: string;
  onQuickAddTeamChange: (value: string) => void;
  name: string;
  onNameChange: (value: string) => void;
  jersey: string;
  onJerseyChange: (value: string) => void;
  onToggle: (teamId: string, playerId: string) => void;
  onAdd: (event: FormEvent<HTMLFormElement>) => void;
  busy: boolean;
}) {
  return (
    <details open className="group rounded-2xl border border-white/10 bg-[#111a2b]">
      <summary className="flex cursor-pointer list-none items-center justify-between gap-3 p-4 sm:p-5">
        <span><span className="block text-xs font-bold uppercase tracking-[0.15em] text-[#10B981]">Match operations</span><span className="mt-1 block font-bold text-white">Manage Squad / Quick Add Player</span></span>
        <span aria-hidden="true" className="flex h-8 w-8 items-center justify-center rounded-lg border border-white/10 text-slate-300 transition group-open:rotate-45">+</span>
      </summary>
      <div className="space-y-5 border-t border-white/[0.07] p-4 sm:p-5">
        <p className="text-sm leading-5 text-slate-400">Toggle each player in or out of this match’s Playing XI. Players not selected remain on the team roster.</p>
        <div className="grid gap-4 lg:grid-cols-2">
          {[teamA, teamB].map((team) => (
            <section key={team.id} className="rounded-xl border border-white/10 bg-[#0B1120]/60 p-3">
              <h3 className="mb-2 font-bold text-white">{team.name}</h3>
              {team.players.length === 0 ? <p className="p-2 text-xs text-slate-500">No team players available.</p> : <ul className="max-h-56 divide-y divide-white/[0.05] overflow-y-auto">{team.players.map((player) => <li key={player.id} className="flex items-center gap-3 py-2"><input type="checkbox" checked={player.is_playing_xi} disabled={busy} onChange={() => onToggle(team.id, player.id)} className="h-4 w-4 accent-emerald-500" /><span className="min-w-0 flex-1 truncate text-sm text-slate-200">{playerLabel(player)}</span><span className={`text-[10px] font-bold uppercase ${player.is_playing_xi ? "text-emerald-300" : "text-slate-500"}`}>{player.is_playing_xi ? "In XI" : "Out"}</span></li>)}</ul>}
            </section>
          ))}
        </div>
        <form onSubmit={onAdd} className="rounded-xl border border-emerald-400/15 bg-emerald-400/[0.03] p-4">
          <h3 className="font-bold text-white">Add New Player</h3>
          <div className="mt-3 grid gap-3 sm:grid-cols-[1fr_1fr_auto]">
            <label className="space-y-1 text-xs font-semibold text-slate-400">Team<select value={quickAddTeamId} onChange={(event) => onQuickAddTeamChange(event.target.value)} className={selectClass}>{[teamA, teamB].map((team) => <option key={team.id} value={team.id}>{team.name}</option>)}</select></label>
            <label className="space-y-1 text-xs font-semibold text-slate-400">Player Name<input required maxLength={100} value={name} onChange={(event) => onNameChange(event.target.value)} className={selectClass} placeholder="Full name" /></label>
            <label className="space-y-1 text-xs font-semibold text-slate-400">Jersey # (optional)<span className="flex gap-2"><input type="number" min={0} max={999} value={jersey} onChange={(event) => onJerseyChange(event.target.value)} className={`${selectClass} w-24`} placeholder="10" /><button type="submit" disabled={busy || !name.trim()} className="min-h-10 flex-1 whitespace-nowrap rounded-lg bg-[#10B981] px-3 text-xs font-black text-[#052016] transition hover:bg-emerald-400 disabled:opacity-50">Add Player</button></span></label>
          </div>
        </form>
      </div>
    </details>
  );
}
