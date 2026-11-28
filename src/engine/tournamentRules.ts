import { PieceSymbol } from 'chess.js';
import { PlayerProfile } from '../data/matchData';

export type TournamentFormat = 'swiss' | 'round_robin' | 'knockout' | 'arena';

export interface TournamentPlayer {
  id: string;
  name: string;
  title?: string;
  rating: number;
  country: string;
  avatar?: string;
  pieceLogo?: PieceSymbol;
  isUser: boolean;
  botDepth: number;
  engineStyle: PlayerProfile['engineStyle'];
  // Running stats
  points: number;
  arenaPoints: number;
  streak: number;
  wins: number;
  draws: number;
  losses: number;
  buchholz: number;
  sonnebornBerger: number;
  performanceRating: number;
  eliminated: boolean;
  opponentsPlayed: string[];
  colorsHistory: Array<'w' | 'b'>;
}

export interface TournamentPairing {
  id: string;
  round: number;
  boardNumber: number;
  whiteId: string;
  blackId: string | null; // null = BYE
  result: '1-0' | '0-1' | '1/2-1/2' | 'BYE' | null;
  reason?: string;
}

export interface TournamentState {
  id: string;
  name: string;
  format: TournamentFormat;
  rated: boolean;
  timeControlId: string;
  timeControlLabel: string;
  totalRounds: number;
  currentRound: number;
  status: 'active' | 'completed';
  players: TournamentPlayer[];
  pairings: TournamentPairing[];
}

export function createTournamentPlayerFromProfile(p: PlayerProfile): TournamentPlayer {
  return {
    id: p.id,
    name: p.name,
    title: p.title,
    rating: p.rating,
    country: p.country,
    avatar: p.avatar,
    pieceLogo: p.pieceLogo,
    isUser: false,
    botDepth: p.botDepth,
    engineStyle: p.engineStyle,
    points: 0,
    arenaPoints: 0,
    streak: 0,
    wins: 0,
    draws: 0,
    losses: 0,
    buchholz: 0,
    sonnebornBerger: 0,
    performanceRating: p.rating,
    eliminated: false,
    opponentsPlayed: [],
    colorsHistory: [],
  };
}

/**
 * Computes official FIDE tiebreaks (Buchholz, Sonneborn-Berger, Rating Performance)
 * and sorts players by Format-appropriate chess rules.
 */
export function rankTournamentPlayers(
  players: TournamentPlayer[],
  pairings: TournamentPairing[],
  format: TournamentFormat
): TournamentPlayer[] {
  const playerMap = new Map<string, TournamentPlayer>();
  const cloned = players.map((p) => ({
    ...p,
    points: 0,
    arenaPoints: 0,
    streak: 0,
    wins: 0,
    draws: 0,
    losses: 0,
    buchholz: 0,
    sonnebornBerger: 0,
    performanceRating: p.rating,
    opponentsPlayed: [] as string[],
    colorsHistory: [] as Array<'w' | 'b'>,
  }));

  cloned.forEach((p) => playerMap.set(p.id, p));

  // Ordered pairings chronologically
  const sortedPairings = [...pairings].sort((a, b) =>
    a.round !== b.round ? a.round - b.round : a.boardNumber - b.boardNumber
  );

  // Pass 1: Points, W/D/L, Arena streaks, Opponents history
  for (const game of sortedPairings) {
    if (!game.result) continue;
    const white = playerMap.get(game.whiteId);
    const black = game.blackId ? playerMap.get(game.blackId) : undefined;

    if (game.result === 'BYE' && white) {
      white.points += 1;
      white.arenaPoints += 2;
      white.wins += 1;
      continue;
    }

    if (!white || !black) continue;

    white.opponentsPlayed.push(black.id);
    black.opponentsPlayed.push(white.id);
    white.colorsHistory.push('w');
    black.colorsHistory.push('b');

    if (game.result === '1-0') {
      white.points += 1;
      white.wins += 1;
      white.streak += 1;
      white.arenaPoints += white.streak >= 3 ? 3 : 2;

      black.losses += 1;
      black.streak = 0;
      if (format === 'knockout') black.eliminated = true;
    } else if (game.result === '0-1') {
      black.points += 1;
      black.wins += 1;
      black.streak += 1;
      black.arenaPoints += black.streak >= 3 ? 3 : 2;

      white.losses += 1;
      white.streak = 0;
      if (format === 'knockout') white.eliminated = true;
    } else if (game.result === '1/2-1/2') {
      white.points += 0.5;
      white.draws += 1;
      white.streak = 0;
      white.arenaPoints += 1;

      black.points += 0.5;
      black.draws += 1;
      black.streak = 0;
      black.arenaPoints += 1;
    }
  }

  // Pass 2: Buchholz, Sonneborn-Berger, FIDE Performance Rating
  for (const p of cloned) {
    let bh = 0;
    let sb = 0;
    let oppRatingSum = 0;
    let oppCount = 0;
    let scoreSum = 0;

    for (const game of sortedPairings) {
      if (!game.result || game.result === 'BYE') continue;
      const isWhite = game.whiteId === p.id;
      const isBlack = game.blackId === p.id;
      if (!isWhite && !isBlack) continue;

      const oppId = isWhite ? game.blackId : game.whiteId;
      if (!oppId) continue;
      const opp = playerMap.get(oppId);
      if (!opp) continue;

      bh += opp.points;
      oppRatingSum += opp.rating;
      oppCount += 1;

      const won =
        (isWhite && game.result === '1-0') || (isBlack && game.result === '0-1');
      const drew = game.result === '1/2-1/2';

      if (won) {
        sb += opp.points;
        scoreSum += 1;
      } else if (drew) {
        sb += opp.points * 0.5;
        scoreSum += 0.5;
      }
    }

    p.buchholz = Number(bh.toFixed(2));
    p.sonnebornBerger = Number(sb.toFixed(2));

    if (oppCount > 0) {
      const avgOpp = oppRatingSum / oppCount;
      const pct = scoreSum / oppCount;
      const dp = pct === 1 ? 400 : pct === 0 ? -400 : Math.round(400 * (2 * pct - 1));
      p.performanceRating = Math.round(avgOpp + dp);
    }
  }

  // Sort according to chess rules
  cloned.sort((a, b) => {
    if (format === 'arena') {
      if (b.arenaPoints !== a.arenaPoints) return b.arenaPoints - a.arenaPoints;
      if (b.points !== a.points) return b.points - a.points;
      if (b.performanceRating !== a.performanceRating) return b.performanceRating - a.performanceRating;
      return b.rating - a.rating;
    }

    if (format === 'knockout') {
      if (a.eliminated !== b.eliminated) return a.eliminated ? 1 : -1;
      if (b.points !== a.points) return b.points - a.points;
      return b.rating - a.rating;
    }

    // Swiss & Round Robin FIDE Tiebreaks: Points -> Buchholz (Swiss) / SB (RR) -> SB -> Wins -> Rating
    if (b.points !== a.points) return b.points - a.points;
    if (format === 'swiss' && b.buchholz !== a.buchholz) return b.buchholz - a.buchholz;
    if (b.sonnebornBerger !== a.sonnebornBerger) return b.sonnebornBerger - a.sonnebornBerger;
    if (format === 'round_robin' && b.buchholz !== a.buchholz) return b.buchholz - a.buchholz;
    if (b.wins !== a.wins) return b.wins - a.wins;
    return b.rating - a.rating;
  });

  return cloned;
}

function chooseColors(p1: TournamentPlayer, p2: TournamentPlayer): [string, string] {
  const p1Whites = p1.colorsHistory.filter((c) => c === 'w').length;
  const p2Whites = p2.colorsHistory.filter((c) => c === 'w').length;
  const p1Last = p1.colorsHistory[p1.colorsHistory.length - 1];
  const p2Last = p2.colorsHistory[p2.colorsHistory.length - 1];

  if (p1Last === 'b' && p2Last === 'w') return [p1.id, p2.id];
  if (p1Last === 'w' && p2Last === 'b') return [p2.id, p1.id];
  return p1Whites <= p2Whites ? [p1.id, p2.id] : [p2.id, p1.id];
}

/**
 * Generates pairings for a given round according to the selected format.
 */
export function generateRoundPairings(
  players: TournamentPlayer[],
  existingPairings: TournamentPairing[],
  round: number,
  format: TournamentFormat
): TournamentPairing[] {
  const ranked = rankTournamentPlayers(players, existingPairings, format);
  const nextPairings: TournamentPairing[] = [];
  let board = 1;

  if (format === 'knockout') {
    const active = ranked.filter((p) => !p.eliminated);
    // Pair 1 vs N, 2 vs N-1 (classic bracket seeding in Round 1, or sequential survivors)
    const pool = [...active];
    while (pool.length >= 2) {
      const p1 = pool.shift()!;
      const p2 = round === 1 ? pool.pop()! : pool.shift()!;
      const [w, b] = chooseColors(p1, p2);
      nextPairings.push({
        id: `r${round}-b${board}`,
        round,
        boardNumber: board++,
        whiteId: w,
        blackId: b,
        result: null,
      });
    }
    if (pool.length === 1) {
      nextPairings.push({
        id: `r${round}-b${board}`,
        round,
        boardNumber: board++,
        whiteId: pool[0].id,
        blackId: null,
        result: 'BYE',
        reason: 'Bracket bye',
      });
    }
    return nextPairings;
  }

  if (format === 'round_robin') {
    // Circle method (Berger schedule)
    const ids = players.map((p) => p.id);
    if (ids.length % 2 === 1) ids.push('__BYE__');
    const n = ids.length;
    const fixed = ids[0];
    const rotating = ids.slice(1);
    const shift = (round - 1) % (n - 1);
    const rotated = [...rotating.slice(shift), ...rotating.slice(0, shift)];
    const order = [fixed, ...rotated];

    for (let i = 0; i < n / 2; i++) {
      const a = order[i];
      const b = order[n - 1 - i];
      if (a === '__BYE__' || b === '__BYE__') {
        const realId = a === '__BYE__' ? b : a;
        nextPairings.push({
          id: `r${round}-b${board}`,
          round,
          boardNumber: board++,
          whiteId: realId,
          blackId: null,
          result: 'BYE',
          reason: 'Round-robin bye',
        });
      } else {
        const whiteFirst = (round + i) % 2 === 0;
        nextPairings.push({
          id: `r${round}-b${board}`,
          round,
          boardNumber: board++,
          whiteId: whiteFirst ? a : b,
          blackId: whiteFirst ? b : a,
          result: null,
        });
      }
    }
    return nextPairings;
  }

  // Swiss & Arena: pair adjacent ranked players avoiding repeats when possible
  const unpaired = [...ranked];
  while (unpaired.length >= 2) {
    const p1 = unpaired.shift()!;
    let partnerIdx = unpaired.findIndex((cand) => !p1.opponentsPlayed.includes(cand.id));
    if (partnerIdx === -1) partnerIdx = 0; // fallback if all already played
    const [p2] = unpaired.splice(partnerIdx, 1);
    const [w, b] = chooseColors(p1, p2);
    nextPairings.push({
      id: `r${round}-b${board}`,
      round,
      boardNumber: board++,
      whiteId: w,
      blackId: b,
      result: null,
    });
  }

  if (unpaired.length === 1) {
    nextPairings.push({
      id: `r${round}-b${board}`,
      round,
      boardNumber: board++,
      whiteId: unpaired[0].id,
      blackId: null,
      result: 'BYE',
      reason: 'Full-point Swiss bye',
    });
  }

  return nextPairings;
}

/**
 * Simulates an AI vs AI pairing using Elo win-expectancy + draw probability.
 * In Knockout format, draws are resolved by Armageddon tiebreak so someone advances.
 */
export function simulateAiMatchResult(
  white: TournamentPlayer,
  black: TournamentPlayer,
  format: TournamentFormat
): { result: '1-0' | '0-1' | '1/2-1/2'; reason: string } {
  const diff = white.rating - black.rating + 25; // slight White first-move edge
  const expectedWhite = 1 / (1 + Math.pow(10, -diff / 400));

  const avgRating = (white.rating + black.rating) / 2;
  const drawChance =
    format === 'knockout'
      ? 0
      : avgRating > 2800
      ? 0.36
      : avgRating > 2100
      ? 0.24
      : 0.14;

  const roll = Math.random();
  const winThreshold = expectedWhite * (1 - drawChance);
  const drawThreshold = winThreshold + drawChance;

  if (roll < winThreshold) {
    return { result: '1-0', reason: 'Checkmate / Resignation' };
  }
  if (roll < drawThreshold) {
    return { result: '1/2-1/2', reason: 'Drawn by repetition' };
  }
  return { result: '0-1', reason: 'Checkmate / Resignation' };
}
