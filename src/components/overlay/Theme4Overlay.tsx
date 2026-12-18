"use client";

import type { CSSProperties } from "react";

interface Team { id: string; name: string; short_name: string | null; logo_url: string | null; players: { id: string; full_name: string }[] }
interface Player { id: string; full_name: string }
interface Ball { id: string; runs_off_bat: number; extra_runs: number; is_wicket: boolean; is_legal_delivery: boolean; extra_type: string | null }
interface Props {
  match: { venue: string | null; cricket_format: string; total_overs: number };
  innings: { innings_number: number } | null;
  summaryInnings: unknown[]; teamA: Team; teamB: Team; battingTeam: Team; bowlingTeam: Team;
  striker?: Player; nonStriker?: Player; bowler?: Player; runs: number; wickets: number; legalBalls: number; ballsPerOver: number;
  overEvents: Ball[]; allEvents: Ball[]; target: number | null; runsNeeded: number | null; ballsRemaining: number; crr: string; tossSummary: string;
  bowlerRuns: number; bowlerWickets: number; bowlerOvers: string; matchTitle: string; activeGraphic: string; showScoreBug: boolean;
  showCareerRuns: boolean; showCareerWickets: boolean; careerRuns: Record<string, number>; careerWickets: Record<string, number>;
  graphic: { event: string } | null; lowerThird: { heading: string; name: string; primary: string; stats: {label:string;value:string}[] } | null;
  speedKph: number | null; speedVisible: boolean; statGraphic: string | null; introPhase: string;
}
const short=(t:Team)=>t.short_name||t.name.slice(0,3).toUpperCase();
export default function Theme4Overlay(p: Props) {
 const balls=Array.from({length:6},(_,i)=>p.overEvents[i]);
 const stats=(player?:Player)=>player?p.allEvents.filter(b=>b!==undefined).reduce((a,b)=>a,0):0;
 const batterRuns=(id?:string)=>p.allEvents.filter((b:any)=>b.striker_id===id).reduce((n,b)=>n+b.runs_off_bat,0);
 const batterBalls=(id?:string)=>p.allEvents.filter((b:any)=>b.striker_id===id&&b.is_legal_delivery).length;
 const mark=(team:Team)=><span className="t4-logo" style={team.logo_url?{backgroundImage:`url(${team.logo_url})`}:undefined}>{team.logo_url?"":short(team)}</span>;
 return <main className="theme4-root" aria-label="Emerald Diagonal Broadcast"><div className="t4-stage">
 {p.introPhase!=="done"&&<div className="t4-intro">{p.matchTitle} · {p.match.cricket_format.toUpperCase()} · {p.match.venue}</div>}
 {p.activeGraphic==="vs_card"&&<section className="t4-card t4-vs">{mark(p.teamA)}<b>{p.teamA.name}</b><strong>VS</strong>{mark(p.teamB)}<b>{p.teamB.name}</b></section>}
 {p.activeGraphic.includes("squad")&&<section className="t4-card t4-summary">{(p.activeGraphic.includes("a")?p.teamA:p.teamB).players.map(x=><div className="t4-row" key={x.id}>{x.full_name}</div>)}</section>}
 {p.statGraphic&&<section className="t4-card t4-summary"><h2>{p.statGraphic.toUpperCase()}</h2><div className="t4-row">{p.matchTitle} · {short(p.battingTeam)} {p.runs}/{p.wickets}</div></section>}
 {p.showScoreBug&&<><section className="t4-scoreboard"><div className="t4-team">{mark(p.battingTeam)}<b>{short(p.battingTeam)}</b><strong>{p.runs}-{p.wickets}</strong><small>OVERS {Math.floor(p.legalBalls/p.ballsPerOver)}.{p.legalBalls%p.ballsPerOver}<i>P</i></small></div><div className="t4-batters"><div className="t4-batter active">▶ {p.striker?.full_name||"—"}<b>{batterRuns(p.striker?.id)} <small>({batterBalls(p.striker?.id)})</small></b></div><div className="t4-batter">{p.nonStriker?.full_name||"—"}<b>{batterRuns(p.nonStriker?.id)} <small>({batterBalls(p.nonStriker?.id)})</small></b></div></div><div className="t4-context"><b>{p.target===null?"CURRENT RATE":`TARGET ${p.target}`}</b><span>{p.target===null?p.crr:`NEED ${p.runsNeeded} OFF ${p.ballsRemaining}`}</span></div><div className="t4-bowler"><b>{p.bowler?.full_name||"BOWLER"}</b><strong>{p.bowlerWickets}-{p.bowlerRuns} <small>{p.bowlerOvers}</small></strong><div className="t4-balls">{balls.map((b,i)=><i key={i} className={b?(b.is_wicket?"wicket":b.runs_off_bat===6?"six":b.runs_off_bat===4?"four":"run"):"empty"}>{b?(b.is_wicket?"W":String(b.runs_off_bat+b.extra_runs)):""}</i>)}</div></div><div className="t4-opponent">{mark(p.bowlingTeam)}{short(p.bowlingTeam)}</div></section><div className="t4-ticker">CURRENT RATE {p.crr} <span>//</span> {p.tossSummary}</div></>}
 {p.lowerThird&&<section className="t4-card t4-lower"><b>{p.lowerThird.heading}</b><strong>{p.lowerThird.name}</strong><span>{p.lowerThird.primary}</span>{p.lowerThird.stats.map(s=><i key={s.label}>{s.label} <b>{s.value}</b></i>)}</section>}
 {p.graphic&&<div className={`t4-event ${p.graphic.event.toLowerCase()}`}><div className="t4-watermark">{p.graphic.event}　{p.graphic.event}　{p.graphic.event}</div><strong>{p.graphic.event==="SIX"?"SIX":p.graphic.event==="FOUR"?"FOUR":"WICKET"}</strong></div>}
 </div></main>;
}
