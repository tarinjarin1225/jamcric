export type PublicPlayer = { id: string; full_name: string; player_code: string; avatar_url?: string | null };
export type PublicTeam = { id: string; name: string; short_name?: string | null };
export type PublicMatch = { id: string; team_a_id: string; team_b_id: string; winner_team_id: string | null; status: string; result_summary?: string | null; cricket_format?: string | null; total_overs?: number | null; match_date?: string | null; venue?: string | null };
export type PublicInnings = { id: string; match_id: string; innings_number: number; total_runs: number; wickets: number; legal_balls: number; is_completed: boolean };
export type PublicBall = { id: string; match_id: string; innings_id: string; ball_sequence: number; striker_id: string | null; bowler_id: string | null; runs_off_bat: number; extra_runs: number; extra_type: string | null; is_legal_delivery: boolean; is_wicket: boolean; dismissal_type: string | null; dismissed_player_id: string | null; is_deleted: boolean };
export type PlayerCareerStats = { matches: number; innings: number; runs: number; balls: number; average: number; strikeRate: number; highScore: number; fours: number; sixes: number; wickets: number; overs: string; conceded: number; economy: number; bestBowling: string };

export function careerStats(playerId: string, balls: PublicBall[], innings: PublicInnings[], appearanceMatchIds: string[]): PlayerCareerStats {
  const active = balls.filter((ball) => !ball.is_deleted);
  const batting = active.filter((ball) => ball.striker_id === playerId && ball.extra_type !== "wide");
  const dismissed = new Set(active.filter((ball) => ball.is_wicket && ball.dismissed_player_id === playerId).map((ball) => ball.innings_id));
  const inningRuns = new Map<string, number>();
  for (const ball of batting) inningRuns.set(ball.innings_id, (inningRuns.get(ball.innings_id) ?? 0) + ball.runs_off_bat);
  const inningsWithBat = new Set(batting.map((ball) => ball.innings_id));
  const bowling = active.filter((ball) => ball.bowler_id === playerId);
  const legalBalls = bowling.filter((ball) => ball.is_legal_delivery).length;
  const conceded = bowling.reduce((sum, ball) => sum + ball.runs_off_bat + (["wide", "no_ball"].includes(ball.extra_type ?? "") ? ball.extra_runs : 0), 0);
  const wickets = bowling.filter((ball) => ball.is_wicket && !["run_out", "retired_hurt", "retired_out"].includes(ball.dismissal_type ?? "")).length;
  const spells = new Map<string, { wickets: number; conceded: number }>();
  for (const ball of bowling) {
    const spell = spells.get(ball.innings_id) ?? { wickets: 0, conceded: 0 };
    spell.conceded += ball.runs_off_bat + (["wide", "no_ball"].includes(ball.extra_type ?? "") ? ball.extra_runs : 0);
    if (ball.is_wicket && !["run_out", "retired_hurt", "retired_out"].includes(ball.dismissal_type ?? "")) spell.wickets++;
    spells.set(ball.innings_id, spell);
  }
  const best = Array.from(spells.values()).sort((a, b) => b.wickets - a.wickets || a.conceded - b.conceded)[0];
  const runs = batting.reduce((sum, ball) => sum + ball.runs_off_bat, 0);
  const ballsFaced = batting.length;
  const outs = dismissed.size;
  const overText = `${Math.floor(legalBalls / 6)}.${legalBalls % 6}`;
  return { matches: new Set(appearanceMatchIds).size, innings: inningsWithBat.size, runs, balls: ballsFaced, average: outs ? runs / outs : runs, strikeRate: ballsFaced ? runs * 100 / ballsFaced : 0, highScore: Math.max(0, ...Array.from(inningRuns.values())), fours: batting.filter((ball) => ball.runs_off_bat === 4).length, sixes: batting.filter((ball) => ball.runs_off_bat === 6).length, wickets, overs: overText, conceded, economy: legalBalls ? conceded * 6 / legalBalls : 0, bestBowling: best ? `${best.wickets}/${best.conceded}` : "—" };
}

export function formatOvers(legalBalls: number) { return `${Math.floor(legalBalls / 6)}.${legalBalls % 6}`; }
