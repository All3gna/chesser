import { Chess, Color, PieceSymbol } from 'chess.js';

export interface PastMatchRecord {
  id: string;
  date: string;
  opponent: string;
  opponentRating: number;
  userColor: 'w' | 'b';
  result: 'Win' | 'Draw' | 'Loss';
  score: '1–0' | '0–1' | '½–½';
  reason: string;
  timeControl: string;
  rated: boolean;
  ratingAfter: number;
  ratingDelta: number;
  opening: string;
  initialFen?: string;
  moves: string[];
}

export type MoveQuality =
  | 'Brilliant'
  | 'Great'
  | 'Best'
  | 'Excellent'
  | 'Good'
  | 'Inaccuracy'
  | 'Mistake'
  | 'Miss'
  | 'Blunder';

export interface AnalyzedMove {
  ply: number; // 1-indexed
  moveNumber: number;
  color: 'w' | 'b';
  san: string;
  from: string;
  to: string;
  fenBefore: string;
  fenAfter: string;
  evalBeforeCp: number; // White perspective
  evalAfterCp: number; // White perspective
  cpLoss: number;
  quality: MoveQuality;
  bestSan: string;
  bestFrom: string;
  bestTo: string;
  bestEvalCp: number; // White perspective
  commentary: string;
}

export type MoveQualityCounts = Record<MoveQuality, number>;

export interface MatchAnalysisSummary {
  moves: AnalyzedMove[];
  whiteAccuracy: number;
  blackAccuracy: number;
  whiteEstimatedRating: number;
  blackEstimatedRating: number;
  counts: {
    white: MoveQualityCounts;
    black: MoveQualityCounts;
  };
  userAccuracy: number;
  inaccuracies: number;
  mistakes: number;
  misses: number;
  blunders: number;
}

const FAST_PIECE_VALUES: Record<PieceSymbol, number> = {
  p: 100,
  n: 320,
  b: 330,
  r: 500,
  q: 900,
  k: 20000,
};

const CENTER_BONUS = [
  [0, 0, 0, 0, 0, 0, 0, 0],
  [5, 5, 5, 5, 5, 5, 5, 5],
  [0, 5, 12, 16, 16, 12, 5, 0],
  [0, 5, 14, 24, 24, 14, 5, 0],
  [0, 5, 14, 24, 24, 14, 5, 0],
  [0, 5, 10, 14, 14, 10, 5, 0],
  [5, 5, 5, 0, 0, 5, 5, 5],
  [0, 0, 0, 0, 0, 0, 0, 0],
];

function emptyQualityCounts(): MoveQualityCounts {
  return {
    Brilliant: 0,
    Great: 0,
    Best: 0,
    Excellent: 0,
    Good: 0,
    Inaccuracy: 0,
    Mistake: 0,
    Miss: 0,
    Blunder: 0,
  };
}

function fastStaticWhiteCp(chess: Chess): number {
  const inCheck = chess.inCheck();
  if (inCheck && chess.isCheckmate()) {
    return chess.turn() === 'w' ? -99999 : 99999;
  }

  const board = chess.board();
  let score = 0;
  let wBishops = 0;
  let bBishops = 0;

  for (let r = 0; r < 8; r++) {
    for (let c = 0; c < 8; c++) {
      const p = board[r][c];
      if (!p) continue;
      if (p.type === 'b') {
        if (p.color === 'w') wBishops++;
        else bBishops++;
      }
      const positional = p.type === 'k' ? 0 : CENTER_BONUS[r][c];
      const val = FAST_PIECE_VALUES[p.type] + positional;
      score += p.color === 'w' ? val : -val;
    }
  }

  if (wBishops >= 2) score += 28;
  if (bBishops >= 2) score -= 28;
  if (inCheck) {
    score += chess.turn() === 'w' ? -18 : 18;
  }
  return score;
}

function evalWithBestReply(chessAfterMove: Chess, moverColor: Color): number {
  if (chessAfterMove.inCheck() && chessAfterMove.isCheckmate()) {
    return 99999;
  }
  if (chessAfterMove.isInsufficientMaterial() || chessAfterMove.isThreefoldRepetition()) {
    return 0;
  }

  const staticWhite = fastStaticWhiteCp(chessAfterMove);
  let worstForMover = moverColor === 'w' ? staticWhite : -staticWhite;

  const replies = chessAfterMove.moves({ verbose: true });
  if (replies.length === 0) return 0; // stalemate

  const forcing = replies.filter(
    (r) => Boolean(r.captured) || Boolean(r.promotion) || r.san.includes('+') || r.san.includes('#')
  );

  for (const r of forcing) {
    chessAfterMove.move(r);
    const whiteScore = fastStaticWhiteCp(chessAfterMove);
    const moverScore = moverColor === 'w' ? whiteScore : -whiteScore;
    if (moverScore < worstForMover) {
      worstForMover = moverScore;
    }
    chessAfterMove.undo();
  }
  return worstForMover;
}

function classifyMoveQuality(params: {
  cpLoss: number;
  isBest: boolean;
  secondBestGap: number;
  isSoundSacrifice: boolean;
  missedWinningTactic: boolean;
  playedMoverScore: number;
  prevMoverEval: number;
}): MoveQuality {
  const {
    cpLoss,
    isBest,
    secondBestGap,
    isSoundSacrifice,
    missedWinningTactic,
    playedMoverScore,
    prevMoverEval,
  } = params;

  if (isSoundSacrifice && cpLoss <= 22 && playedMoverScore >= 40) {
    return 'Brilliant';
  }
  if (cpLoss <= 18 && secondBestGap >= 110) {
    return 'Great';
  }
  if (isBest || cpLoss <= 18) return 'Best';
  if (cpLoss <= 42) return 'Excellent';
  if (cpLoss <= 85) return 'Good';
  if (missedWinningTactic && playedMoverScore >= prevMoverEval - 120) {
    return 'Miss';
  }
  if (cpLoss <= 165) return 'Inaccuracy';
  if (cpLoss <= 330) return 'Mistake';
  return 'Blunder';
}

function buildCommentary(
  quality: MoveQuality,
  san: string,
  bestSan: string,
  cpLoss: number,
  evalAfterCp: number,
  bestEvalCp: number,
  color: 'w' | 'b'
): string {
  const formatEval = (cp: number) => {
    if (Math.abs(cp) >= 90000) return cp > 0 ? '+M' : '-M';
    const pawns = (cp / 100).toFixed(1);
    return cp > 0 ? `+${pawns}` : pawns;
  };
  const sideLabel = color === 'w' ? 'White' : 'Black';

  switch (quality) {
    case 'Brilliant':
      return `Brilliant (${san}!!): fearless tactical sacrifice seizing decisive compensation (${formatEval(evalAfterCp)}).`;
    case 'Great':
      return `Great move (${san}!): the only strong continuation in a sharp position (${formatEval(evalAfterCp)}).`;
    case 'Best':
      return `${san} matches the engine’s top choice (${formatEval(evalAfterCp)}).`;
    case 'Excellent':
      return `${san} is an accurate, near-optimal continuation (${formatEval(evalAfterCp)}).`;
    case 'Good':
      return `${san} is a solid playable move (${formatEval(evalAfterCp)}).`;
    case 'Inaccuracy':
      return `${san} gives up minor initiative (−${(cpLoss / 100).toFixed(1)}). ${bestSan} kept ${sideLabel} slightly better (${formatEval(bestEvalCp)}).`;
    case 'Mistake':
      return `Mistake (${san}?): drops ${(cpLoss / 100).toFixed(1)} pawns of evaluation. ${bestSan} maintained ${formatEval(bestEvalCp)}.`;
    case 'Miss':
      return `Missed win (${san}): overlooked a sharp tactical shot. ${bestSan} achieved ${formatEval(bestEvalCp)}.`;
    case 'Blunder':
      return `Blunder (${san}??): critical tactical oversight (−${(cpLoss / 100).toFixed(1)}). ${bestSan} was required (${formatEval(bestEvalCp)}).`;
  }
}

function computeAccuracyFromAcpl(acpl: number): number {
  const raw = 103.1668 * Math.exp(-0.0038 * acpl) - 3.1668;
  return Number(Math.max(25, Math.min(99.6, raw)).toFixed(1));
}

function computeEstimatedPlayRating(
  accuracy: number,
  opponentRating: number,
  userResultScore: number
): number {
  const perfAdjustment = (accuracy - 76) * 14 + (userResultScore - 0.5) * 140;
  const est = Math.round((opponentRating + perfAdjustment) / 5) * 5;
  return Math.max(400, Math.min(3400, est));
}

export function analyzeMatchMoves(match: PastMatchRecord): MatchAnalysisSummary {
  const chess = match.initialFen ? new Chess(match.initialFen) : new Chess();
  const analyzed: AnalyzedMove[] = [];
  let prevWhiteEval = 20;

  for (let i = 0; i < match.moves.length; i++) {
    const sanInput = match.moves[i];
    const fenBefore = chess.fen();
    const color = chess.turn();
    const moveNumber = chess.moveNumber();
    const prevMoverEval = color === 'w' ? prevWhiteEval : -prevWhiteEval;

    // 1-ply pre-scan of all legal moves to pick top 3 candidates
    const legal = chess.moves({ verbose: true });
    const scoredCandidates: Array<{
      san: string;
      from: string;
      to: string;
      preScore: number;
    }> = [];

    for (const cand of legal) {
      chess.move(cand);
      const wScore = fastStaticWhiteCp(chess);
      const mScore = color === 'w' ? wScore : -wScore;
      scoredCandidates.push({
        san: cand.san,
        from: cand.from,
        to: cand.to,
        preScore: mScore,
      });
      chess.undo();
    }

    scoredCandidates.sort((a, b) => b.preScore - a.preScore);
    const shortlist = scoredCandidates.slice(0, 3);

    const deepCandidates: Array<{
      san: string;
      from: string;
      to: string;
      score: number;
    }> = [];

    for (const cand of shortlist) {
      chess.move(cand.san);
      const deepMoverScore = evalWithBestReply(chess, color);
      chess.undo();
      deepCandidates.push({ ...cand, score: deepMoverScore });
    }
    deepCandidates.sort((a, b) => b.score - a.score);

    const bestCand = deepCandidates[0] ?? { san: sanInput, from: '', to: '', score: 0 };
    const secondCand = deepCandidates[1];
    const secondBestGap = secondCand ? Math.max(0, bestCand.score - secondCand.score) : 0;

    // Play the actual move
    const played = chess.move(sanInput);
    if (!played) break;

    const fenAfter = chess.fen();
    const playedMoverScore = evalWithBestReply(chess, color);
    const playedWhiteEval = color === 'w' ? playedMoverScore : -playedMoverScore;

    // Check if the played move leaves a higher-value non-pawn piece vulnerable (sacrifice heuristic)
    const pieceVal = FAST_PIECE_VALUES[played.piece];
    const capturedVal = played.captured ? FAST_PIECE_VALUES[played.captured] : 0;
    const isMaterialSac =
      played.piece !== 'p' &&
      played.piece !== 'k' &&
      pieceVal - capturedVal >= 280 &&
      chess.moves({ verbose: true }).some((opp) => opp.to === played.to && opp.captured);

    const effectiveBestMover = Math.max(bestCand.score, playedMoverScore);
    const effectiveBestCand =
      playedMoverScore >= bestCand.score
        ? { san: played.san, from: played.from, to: played.to }
        : bestCand;
    const effectiveBestWhite = color === 'w' ? effectiveBestMover : -effectiveBestMover;

    const rawLoss = Math.max(0, effectiveBestMover - playedMoverScore);
    const cpLoss = Math.min(1200, rawLoss);
    const isBest = played.san === effectiveBestCand.san;

    const missedWinningTactic =
      cpLoss >= 165 &&
      (effectiveBestMover >= 90000 || effectiveBestMover - prevMoverEval >= 220);

    const quality = classifyMoveQuality({
      cpLoss,
      isBest,
      secondBestGap,
      isSoundSacrifice: Boolean(isMaterialSac),
      missedWinningTactic,
      playedMoverScore,
      prevMoverEval,
    });

    analyzed.push({
      ply: i + 1,
      moveNumber,
      color,
      san: played.san,
      from: played.from,
      to: played.to,
      fenBefore,
      fenAfter,
      evalBeforeCp: prevWhiteEval,
      evalAfterCp: playedWhiteEval,
      cpLoss,
      quality,
      bestSan: effectiveBestCand.san,
      bestFrom: effectiveBestCand.from,
      bestTo: effectiveBestCand.to,
      bestEvalCp: effectiveBestWhite,
      commentary: buildCommentary(
        quality,
        played.san,
        effectiveBestCand.san,
        cpLoss,
        playedWhiteEval,
        effectiveBestWhite,
        color
      ),
    });

    prevWhiteEval = playedWhiteEval;
  }

  const whiteCounts = emptyQualityCounts();
  const blackCounts = emptyQualityCounts();
  const whiteMoves: AnalyzedMove[] = [];
  const blackMoves: AnalyzedMove[] = [];

  for (const m of analyzed) {
    if (m.color === 'w') {
      whiteMoves.push(m);
      whiteCounts[m.quality]++;
    } else {
      blackMoves.push(m);
      blackCounts[m.quality]++;
    }
  }

  const whiteAcpl =
    whiteMoves.length > 0
      ? whiteMoves.reduce((s, m) => s + Math.min(450, m.cpLoss), 0) / whiteMoves.length
      : 0;
  const blackAcpl =
    blackMoves.length > 0
      ? blackMoves.reduce((s, m) => s + Math.min(450, m.cpLoss), 0) / blackMoves.length
      : 0;

  const whiteAccuracy = computeAccuracyFromAcpl(whiteAcpl);
  const blackAccuracy = computeAccuracyFromAcpl(blackAcpl);

  const userScore = match.result === 'Win' ? 1 : match.result === 'Draw' ? 0.5 : 0;
  const whiteBase = match.userColor === 'w' ? match.opponentRating : match.ratingAfter;
  const blackBase = match.userColor === 'b' ? match.opponentRating : match.ratingAfter;

  const whiteEstimatedRating = computeEstimatedPlayRating(
    whiteAccuracy,
    whiteBase,
    match.userColor === 'w' ? userScore : 1 - userScore
  );
  const blackEstimatedRating = computeEstimatedPlayRating(
    blackAccuracy,
    blackBase,
    match.userColor === 'b' ? userScore : 1 - userScore
  );

  const userCounts = match.userColor === 'w' ? whiteCounts : blackCounts;
  const userAccuracy = Math.round(match.userColor === 'w' ? whiteAccuracy : blackAccuracy);

  return {
    moves: analyzed,
    whiteAccuracy,
    blackAccuracy,
    whiteEstimatedRating,
    blackEstimatedRating,
    counts: {
      white: whiteCounts,
      black: blackCounts,
    },
    userAccuracy,
    inaccuracies: userCounts.Inaccuracy,
    mistakes: userCounts.Mistake,
    misses: userCounts.Miss,
    blunders: userCounts.Blunder,
  };
}

export function parseMovesForReview(pgnOrMovesText: string): {
  moves: string[];
  initialFen?: string;
  error?: string;
} {
  const trimmed = pgnOrMovesText.trim();
  if (!trimmed) {
    return { moves: [], error: 'Paste a PGN or move list to analyze.' };
  }

  const chess = new Chess();
  try {
    chess.loadPgn(trimmed);
    const hist = chess.history();
    if (hist.length > 0) {
      return { moves: hist };
    }
  } catch {
    // Fall through to token-by-token SAN parsing
  }

  const cleaned = trimmed
    .replace(/\{[^}]*\}/g, ' ')
    .replace(/\[[^\]]*\]/g, ' ')
    .replace(/\d+\.+/g, ' ')
    .replace(/\b(1-0|0-1|1\/2-1\/2|\*)\b/g, ' ')
    .trim();

  const tokens = cleaned.split(/\s+/).filter(Boolean);
  if (tokens.length === 0) {
    return { moves: [], error: 'No valid chess moves found.' };
  }

  const probe = new Chess();
  const parsed: string[] = [];
  for (const tok of tokens) {
    try {
      const res = probe.move(tok);
      if (!res) {
        return { moves: [], error: `Invalid move "${tok}" at ply ${parsed.length + 1}.` };
      }
      parsed.push(res.san);
    } catch {
      return { moves: [], error: `Invalid move "${tok}" at ply ${parsed.length + 1}.` };
    }
  }

  return { moves: parsed };
}

export const INITIAL_MATCH_HISTORY: PastMatchRecord[] = [
  {
    id: 'm-nov27',
    date: 'Nov 27',
    opponent: 'Sofia Reyes',
    opponentRating: 1940,
    userColor: 'w',
    result: 'Win',
    score: '1–0',
    reason: 'Checkmate',
    timeControl: '3|2 Blitz',
    rated: true,
    ratingAfter: 1842,
    ratingDelta: 14,
    opening: 'Italian Game · C50',
    moves: [
      'e4', 'e5', 'Nf3', 'Nc6', 'Bc4', 'Bc5', 'c3', 'Nf6',
      'd4', 'exd4', 'cxd4', 'Bb4+', 'Nc3', 'Nxe4', 'O-O', 'Nxc3',
      'bxc3', 'Bxc3', 'Qb3', 'Bxa1', 'Bxf7+', 'Kf8', 'Bg5', 'Ne7',
      'Ne5', 'Bxd4', 'Bg6', 'd5', 'Qf3+', 'Nf5', 'Bxd8', 'Bxe5',
      'Bxf5', 'Ke8', 'Bh4', 'Rf8', 'Qh5+', 'Rf7', 'Bxh7', 'Be6',
      'Bg6',
    ],
  },
  {
    id: 'm-nov25',
    date: 'Nov 25',
    opponent: 'Kenji Kuroda (GM)',
    opponentRating: 2715,
    userColor: 'b',
    result: 'Loss',
    score: '0–1',
    reason: 'Resignation',
    timeControl: '3|2 Blitz',
    rated: true,
    ratingAfter: 1828,
    ratingDelta: -6,
    opening: 'Sicilian Defense · B90',
    moves: [
      'e4', 'c5', 'Nf3', 'd6', 'd4', 'cxd4', 'Nxd4', 'Nf6',
      'Nc3', 'a6', 'Be3', 'e5', 'Nb3', 'Be6', 'f3', 'Be7',
      'Qd2', 'O-O', 'O-O-O', 'Nbd7', 'g4', 'b5', 'g5', 'Nh5',
      'Kb1', 'Nb6', 'Nd5', 'Nxd5', 'exd5', 'Bf5', 'Na5', 'Nf4',
      'Nc6', 'Qc7', 'Bxf4', 'exf4', 'Qxf4', 'Bg6', 'h4', 'Rac8',
      'h5', 'Bxc2+', 'Kxc2', 'Qd7', 'Kb1',
    ],
  },
  {
    id: 'm-nov23',
    date: 'Nov 23',
    opponent: 'Club Swiss Rd 4',
    opponentRating: 1890,
    userColor: 'w',
    result: 'Win',
    score: '1–0',
    reason: 'Checkmate',
    timeControl: '3|2 Blitz',
    rated: true,
    ratingAfter: 1834,
    ratingDelta: 13,
    opening: "Queen's Gambit Declined · D37",
    moves: [
      'd4', 'd5', 'c4', 'e6', 'Nc3', 'Nf6', 'Bg5', 'Be7',
      'e3', 'O-O', 'Nf3', 'Nbd7', 'Rc1', 'c6', 'Bd3', 'dxc4',
      'Bxc4', 'Nd5', 'Bxe7', 'Qxe7', 'O-O', 'Nxc3', 'Rxc3', 'e5',
      'Nxe5', 'Nxe5', 'dxe5', 'Qxe5', 'f4', 'Qe7', 'f5', 'Rd8',
      'Qh5', 'Qf6', 'e4', 'b5', 'Bb3', 'Bb7', 'e5', 'Qxe5',
      'Qxf7+', 'Kh8', 'f6', 'gxf6', 'Rh3', 'Qd4+', 'Kh1', 'Rd7',
      'Rxh7#',
    ],
  },
  {
    id: 'm-nov20',
    date: 'Nov 20',
    opponent: 'Marcus Chen',
    opponentRating: 1856,
    userColor: 'w',
    result: 'Win',
    score: '1–0',
    reason: 'Resignation',
    timeControl: '3|2 Blitz',
    rated: true,
    ratingAfter: 1821,
    ratingDelta: 14,
    opening: 'Ruy Lopez · C65',
    moves: [
      'e4', 'e5', 'Nf3', 'Nc6', 'Bb5', 'Nf6', 'O-O', 'Nxe4',
      'd4', 'Nd6', 'Bxc6', 'dxc6', 'dxe5', 'Nf5', 'Qxd8+', 'Kxd8',
      'Nc3', 'Ke8', 'h3', 'h5', 'Bf4', 'Be7', 'Rad1', 'Be6',
      'Ng5', 'Bxg5', 'Bxg5', 'b6', 'Rfe1', 'a5', 'Ne2', 'c5',
      'Nf4', 'Nd4', 'c3', 'Nc6', 'Nxe6', 'fxe6', 'Re4',
    ],
  },
  {
    id: 'm-nov16',
    date: 'Nov 16',
    opponent: 'Sofia Reyes',
    opponentRating: 1940,
    userColor: 'b',
    result: 'Loss',
    score: '0–1',
    reason: 'Checkmate',
    timeControl: '3|2 Blitz',
    rated: true,
    ratingAfter: 1807,
    ratingDelta: -8,
    opening: 'French Defense · C01',
    moves: [
      'e4', 'e6', 'd4', 'd5', 'Nc3', 'Bb4', 'e5', 'c5',
      'a3', 'Bxc3+', 'bxc3', 'Ne7', 'Qg4', 'Qc7', 'Qxg7', 'Rg8',
      'Qxh7', 'cxd4', 'Ne2', 'Nbc6', 'f4', 'dxc3', 'Qd3', 'd4',
      'Nxd4', 'Nxd4', 'Qxd4', 'Bd7', 'Rb1', 'Nf5', 'Qf2', 'Qc6',
      'Rg1', 'Qe4+', 'Qe2', 'Qd4', 'Qf2', 'O-O-O', 'Bd3', 'Bc6',
      'g4', 'Qxf2+', 'Kxf2', 'Nd4', 'Be3', 'Nf3', 'Rg3', 'Nxh2',
      'g5', 'Rh8', 'Kg1', 'Nf3+', 'Kf2', 'Rh2+', 'Rg2', 'Rxg2+',
      'Kxg2', 'Nxe5+', 'Kg3', 'Nxd3', 'cxd3', 'Rxd3', 'Kf2', 'c2',
      'Rc1', 'Be4', 'Ke2', 'Rd1', 'Rxd1', 'Bf3+', 'Kxf3', 'cxd1=Q+',
    ],
  },
  {
    id: 'm-nov11',
    date: 'Nov 11',
    opponent: 'Mateo Alvarez (IM)',
    opponentRating: 2460,
    userColor: 'w',
    result: 'Win',
    score: '1–0',
    reason: 'Resignation',
    timeControl: '3|2 Blitz',
    rated: true,
    ratingAfter: 1815,
    ratingDelta: 13,
    opening: 'London System · D02',
    moves: [
      'd4', 'd5', 'Nf3', 'Nf6', 'Bf4', 'c5', 'e3', 'Nc6',
      'c3', 'Qb6', 'Qb3', 'c4', 'Qc2', 'Bf5', 'Qc1', 'Nh5',
      'Bg3', 'Nxg3', 'hxg3', 'e6', 'Nbd2', 'Be7', 'Be2', 'O-O',
      'Nh4', 'Bg6', 'Nxg6', 'hxg6', 'e4', 'Rfe8', 'e5', 'f6',
      'f4', 'fxe5', 'fxe5', 'Rf8', 'Qc2', 'Kf7', 'O-O-O', 'Rh8',
      'Rdf1+', 'Kg8', 'Qxg6',
    ],
  },
  {
    id: 'm-nov06',
    date: 'Nov 06',
    opponent: 'Petra Novak (FM)',
    opponentRating: 2290,
    userColor: 'b',
    result: 'Draw',
    score: '½–½',
    reason: 'Threefold repetition',
    timeControl: '5|0 Blitz',
    rated: true,
    ratingAfter: 1802,
    ratingDelta: 0,
    opening: 'Caro-Kann Defense · B12',
    moves: [
      'e4', 'c6', 'd4', 'd5', 'e5', 'Bf5', 'Nf3', 'e6',
      'Be2', 'c5', 'Be3', 'Qb6', 'Nc3', 'Nc6', 'O-O', 'cxd4',
      'Nxd4', 'Nxd4', 'Bxd4', 'Qc7', 'Bb5+', 'Kd8', 'Bd3', 'Bg6',
      'Nb5', 'Qd7', 'c4', 'Ne7', 'Bxa7', 'Nc6', 'Bb6+', 'Kc8',
      'cxd5', 'Qxd5', 'Bxg6', 'Qxb5', 'Bxf7', 'Qxb6', 'Bxe6+', 'Kb8',
      'Qd5', 'Ra5', 'Qd7', 'Bc5', 'Qxg7', 'Rd8', 'Rad1', 'Rxd1',
      'Rxd1', 'Bxf2+', 'Kh1', 'Rxe5', 'Bb3', 'Re7', 'Qf8+', 'Ka7',
      'Rf1', 'Qe3', 'h3', 'Bg3', 'Qf6', 'Qe5', 'Qf3', 'Qe2',
      'Qc3', 'Be5', 'Qc5+', 'Kb8', 'Rf8+', 'Kc7', 'Qd5', 'Qe1+',
    ],
  },
];
