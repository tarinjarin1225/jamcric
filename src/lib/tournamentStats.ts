export type TournamentTeam = { id: string; name: string; shortName?: string | null };
export type TournamentMatch = {
  id: string; createdBy?: string | null; status: string; winnerTeamId: string | null; resultSummary: string | null;
  teamAId: string; teamBId: string; teamA: string; teamB: string; matchDate: string | null; venue: string | null;
  totalOvers?: number; ballsPerOver?: number | null;
};
export type TournamentInnings = {
  id: string; match_id: string; innings_number: number; batting_team_id: string; bowling_team_id: string;
  total_runs: number; wickets: number; legal_balls: number;
};
export type TournamentBall = {
  id: string; innings_id: string; striker_id: string; bowler_id: string; runs_off_bat: number;
  extra_runs: number; extra_type: string | null; is_legal_delivery: boolean; is_wicket: boolean;
  dismissal_type: string | null; dismissed_player_id?: string | null; is_deleted: boolean;
};
export type TournamentPlayer = { id: string; name: string; teamId: string; playerCode?: string };

export type BattingStat = { playerId: string; playerCode?: string; player: string; team: string; innings: number; runs: number; outs: number; balls: number; high: number; fifties: number; hundreds: number; fours: number; sixes: number; average: number; strikeRate: number };
export type BowlingStat = { playerId: string; playerCode?: string; player: string; team: string; balls: number; runs: number; wickets: number; bestWickets: number; bestRuns: number; economy: number };
export type TableStat = { teamId: string; team: string; played: number; won: number; lost: number; tied: number; points: number; runsFor: number; ballsFor: number; runsAgainst: number; ballsAgainst: number; nrr: number };

const bowlingDismissals = new Set(["bowled", "caught", "caught_and_bowled", "lbw", "stumped", "hit_wicket"]);
export function activeTournamentBalls(balls: TournamentBall[]) { return balls.filter((ball) => !ball.is_deleted); }

export function calculateTournamentStats(teams: TournamentTeam[], matches: TournamentMatch[], innings: TournamentInnings[], balls: TournamentBall[], players: TournamentPlayer[]) {
  const activeBalls = activeTournamentBalls(balls);
  const teamNames = new Map(teams.map((team) => [team.id, team.shortName || team.name]));
  const playerMap = new Map(players.map((player) => [player.id, player]));
  const table = new Map<string, TableStat>(teams.map((team) => [team.id, { teamId: team.id, team: team.shortName || team.name, played: 0, won: 0, lost: 0, tied: 0, points: 0, runsFor: 0, ballsFor: 0, runsAgainst: 0, ballsAgainst: 0, nrr: 0 }]));

  for (const match of matches) {
    if (!["completed", "live", "innings_break", "abandoned"].includes(match.status)) continue;
    const a = table.get(match.teamAId); const b = table.get(match.teamBId);
    if (!a || !b) continue;
    a.played += 1; b.played += 1;
    if (match.winnerTeamId === a.teamId) { a.won++; a.points += 2; b.lost++; }
    else if (match.winnerTeamId === b.teamId) { b.won++; b.points += 2; a.lost++; }
    else if (/tie/i.test(match.resultSummary ?? "")) { a.tied++; b.tied++; a.points++; b.points++; }
    else if (match.status === "abandoned" || /no result|abandon/i.test(match.resultSummary ?? "")) { a.points++; b.points++; }
  }

  const inningsById = new Map(innings.map((row) => [row.id, row]));
  const matchById = new Map(matches.map((match) => [match.id, match]));
  for (const row of innings) {
    const batting = table.get(row.batting_team_id); const bowling = table.get(row.bowling_team_id);
    if (!batting || !bowling) continue;
    const match = matchById.get(row.match_id);
    const ballsPerOver = match?.ballsPerOver ?? 6;
    const ballsFaced = row.wickets >= 10 && match?.totalOvers ? match.totalOvers * ballsPerOver : row.legal_balls;
    batting.runsFor += row.total_runs;
    batting.ballsFor += ballsFaced;
    bowling.runsAgainst += row.total_runs;
    bowling.ballsAgainst += ballsFaced;
  }
  const pointTable = Array.from(table.values()).map((row) => {
    const scoredRate = row.ballsFor ? row.runsFor * 6 / row.ballsFor : 0;
    const concededRate = row.ballsAgainst ? row.runsAgainst * 6 / row.ballsAgainst : 0;
    return { ...row, nrr: scoredRate - concededRate };
  }).sort((a, b) => b.points - a.points || b.nrr - a.nrr || b.won - a.won);

  const batStats = new Map<string, BattingStat>();
  const bowlStats = new Map<string, BowlingStat>();
  const byInnings = new Map<string, TournamentBall[]>();
  for (const ball of activeBalls) {
    const inn = inningsById.get(ball.innings_id);
    if (!inn) continue;
    const inningBalls = byInnings.get(inn.id) ?? []; inningBalls.push(ball); byInnings.set(inn.id, inningBalls);
    const batter = playerMap.get(ball.striker_id);
    if (batter) {
      const stat = batStats.get(ball.striker_id) ?? { playerId: batter.id, playerCode: batter.playerCode, player: batter.name, team: teamNames.get(batter.teamId) ?? "—", innings: 0, runs: 0, outs: 0, balls: 0, high: 0, fifties: 0, hundreds: 0, fours: 0, sixes: 0, average: 0, strikeRate: 0 };
      stat.runs += ball.runs_off_bat;
      if (ball.extra_type !== "wide") stat.balls++;
      if (ball.runs_off_bat === 4) stat.fours++;
      if (ball.runs_off_bat === 6) stat.sixes++;
      batStats.set(ball.striker_id, stat);
    }
    const bowler = playerMap.get(ball.bowler_id);
    if (bowler) {
      const stat = bowlStats.get(ball.bowler_id) ?? { playerId: bowler.id, playerCode: bowler.playerCode, player: bowler.name, team: teamNames.get(bowler.teamId) ?? "—", balls: 0, runs: 0, wickets: 0, bestWickets: 0, bestRuns: 0, economy: 0 };
      if (ball.is_legal_delivery) stat.balls++;
      stat.runs += ball.runs_off_bat + (["wide", "no_ball"].includes(ball.extra_type ?? "") ? ball.extra_runs : 0);
      if (ball.is_wicket && bowlingDismissals.has(ball.dismissal_type ?? "")) stat.wickets++;
      bowlStats.set(ball.bowler_id, stat);
    }
  }

  byInnings.forEach((inningBalls) => {
    const batterRuns = new Map<string, number>();
    const dismissed = new Set<string>();
    for (const ball of inningBalls) {
      batterRuns.set(ball.striker_id, (batterRuns.get(ball.striker_id) ?? 0) + ball.runs_off_bat);
      const batter = playerMap.get(ball.striker_id);
      if (batter) {
        const stat = batStats.get(batter.id)!;
        stat.high = Math.max(stat.high, batterRuns.get(ball.striker_id) ?? 0);
      }
      if (ball.is_wicket && ball.dismissal_type !== "retired_hurt") dismissed.add(ball.dismissed_player_id ?? ball.striker_id);
    }
    batterRuns.forEach((runs, playerId) => {
      const stat = batStats.get(playerId); if (!stat) return;
      stat.innings++;
      if (dismissed.has(playerId)) stat.outs++;
      if (runs >= 100) stat.hundreds++;
      else if (runs >= 50) stat.fifties++;
    });
    const perBowler = new Map<string, { wickets: number; runs: number }>();
    for (const ball of inningBalls) {
      const current = perBowler.get(ball.bowler_id) ?? { wickets: 0, runs: 0 };
      current.runs += ball.runs_off_bat + (["wide", "no_ball"].includes(ball.extra_type ?? "") ? ball.extra_runs : 0);
      if (ball.is_wicket && bowlingDismissals.has(ball.dismissal_type ?? "")) current.wickets++;
      perBowler.set(ball.bowler_id, current);
    }
    perBowler.forEach((figure, playerId) => {
      const stat = bowlStats.get(playerId); if (!stat) return;
      if (figure.wickets > stat.bestWickets || (figure.wickets === stat.bestWickets && (stat.bestRuns === 0 || figure.runs < stat.bestRuns))) {
        stat.bestWickets = figure.wickets; stat.bestRuns = figure.runs;
      }
    });
  });

  const batting = Array.from(batStats.values()).map((row) => ({ ...row, average: row.outs ? row.runs / row.outs : row.runs, strikeRate: row.balls ? row.runs * 100 / row.balls : 0 })).sort((a, b) => b.runs - a.runs);
  const bowling = Array.from(bowlStats.values()).map((row) => ({ ...row, economy: row.balls ? row.runs * 6 / row.balls : 0 })).sort((a, b) => b.wickets - a.wickets || a.economy - b.economy);
  return { pointTable, batting, bowling, mostSixes: [...batting].sort((a, b) => b.sixes - a.sixes || b.runs - a.runs), mostFours: [...batting].sort((a, b) => b.fours - a.fours || b.runs - a.runs) };
}
