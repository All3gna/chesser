import { Chess, Color, Move, PieceSymbol } from 'chess.js';

export type EngineStyleProfile =
  | 'all3gna_neural'
  | 'nnue_balanced'
  | 'neural_positional'
  | 'tactical_attack'
  | 'endgame_master'
  | 'aggressive_initiative'
  | 'human_calibrated';

const PIECE_VALUES: Record<PieceSymbol, number> = {
  p: 100,
  n: 320,
  b: 330,
  r: 500,
  q: 900,
  k: 20000,
};

const PAWN_PST = [
  [0, 0, 0, 0, 0, 0, 0, 0],
  [50, 50, 50, 50, 50, 50, 50, 50],
  [10, 10, 20, 30, 30, 20, 10, 10],
  [5, 5, 10, 27, 27, 10, 5, 5],
  [0, 0, 0, 24, 24, 0, 0, 0],
  [5, -5, -10, 0, 0, -10, -5, 5],
  [5, 10, 10, -22, -22, 10, 10, 5],
  [0, 0, 0, 0, 0, 0, 0, 0],
];

const KNIGHT_PST = [
  [-50, -40, -30, -30, -30, -30, -40, -50],
  [-40, -20, 0, 0, 0, 0, -20, -40],
  [-30, 0, 10, 15, 15, 10, 0, -30],
  [-30, 5, 15, 22, 22, 15, 5, -30],
  [-30, 0, 15, 22, 22, 15, 0, -30],
  [-30, 5, 10, 15, 15, 10, 5, -30],
  [-40, -20, 0, 5, 5, 0, -20, -40],
  [-50, -40, -30, -30, -30, -30, -40, -50],
];

const BISHOP_PST = [
  [-20, -10, -10, -10, -10, -10, -10, -20],
  [-10, 0, 0, 0, 0, 0, 0, -10],
  [-10, 0, 5, 10, 10, 5, 0, -10],
  [-10, 5, 5, 10, 10, 5, 5, -10],
  [-10, 0, 10, 10, 10, 10, 0, -10],
  [-10, 10, 10, 10, 10, 10, 10, -10],
  [-10, 5, 0, 0, 0, 0, 5, -10],
  [-20, -10, -10, -10, -10, -10, -10, -20],
];

const ROOK_PST = [
  [0, 0, 0, 0, 0, 0, 0, 0],
  [5, 12, 12, 12, 12, 12, 12, 5],
  [-5, 0, 0, 0, 0, 0, 0, -5],
  [-5, 0, 0, 0, 0, 0, 0, -5],
  [-5, 0, 0, 0, 0, 0, 0, -5],
  [-5, 0, 0, 0, 0, 0, 0, -5],
  [-5, 0, 0, 0, 0, 0, 0, -5],
  [0, 0, 0, 6, 6, 0, 0, 0],
];

const QUEEN_PST = [
  [-20, -10, -10, -5, -5, -10, -10, -20],
  [-10, 0, 0, 0, 0, 0, 0, -10],
  [-10, 0, 5, 5, 5, 5, 0, -10],
  [-5, 0, 5, 5, 5, 5, 0, -5],
  [0, 0, 5, 5, 5, 5, 0, -5],
  [-10, 5, 5, 5, 5, 5, 0, -10],
  [-10, 0, 5, 0, 0, 0, 0, -10],
  [-20, -10, -10, -5, -5, -10, -10, -20],
];

const KING_MID_PST = [
  [-30, -40, -40, -50, -50, -40, -40, -30],
  [-30, -40, -40, -50, -50, -40, -40, -30],
  [-30, -40, -40, -50, -50, -40, -40, -30],
  [-30, -40, -40, -50, -50, -40, -40, -30],
  [-20, -30, -30, -40, -40, -30, -30, -20],
  [-10, -20, -20, -20, -20, -20, -20, -10],
  [20, 20, 0, 0, 0, 0, 20, 20],
  [20, 30, 10, 0, 0, 10, 30, 20],
];

const KING_END_PST = [
  [-50, -40, -30, -20, -20, -30, -40, -50],
  [-30, -20, -10, 0, 0, -10, -20, -30],
  [-30, -10, 20, 30, 30, 20, -10, -30],
  [-30, -10, 30, 40, 40, 30, -10, -30],
  [-30, -10, 30, 40, 40, 30, -10, -30],
  [-30, -10, 20, 30, 30, 20, -10, -30],
  [-30, -30, 0, 0, 0, 0, -30, -30],
  [-50, -30, -30, -30, -30, -30, -30, -50],
];

function getPstValue(
  type: PieceSymbol,
  color: Color,
  row: number,
  col: number,
  isEndgame = false
): number {
  const r = color === 'w' ? row : 7 - row;
  switch (type) {
    case 'p':
      return PAWN_PST[r][col];
    case 'n':
      return KNIGHT_PST[r][col];
    case 'b':
      return BISHOP_PST[r][col];
    case 'r':
      return ROOK_PST[r][col];
    case 'q':
      return QUEEN_PST[r][col];
    case 'k':
      return isEndgame ? KING_END_PST[r][col] : KING_MID_PST[r][col];
  }
}

export function evaluateBoardCp(
  chess: Chess,
  style: EngineStyleProfile = 'nnue_balanced'
): number {
  const inCheck = chess.inCheck();
  if (inCheck && chess.isCheckmate()) {
    return chess.turn() === 'w' ? -99999 : 99999;
  }
  if (chess.isInsufficientMaterial() || chess.isThreefoldRepetition()) {
    return 0;
  }

  const board = chess.board();
  let score = 0;
  let whiteBishops = 0;
  let blackBishops = 0;
  let nonKingMaterial = 0;

  // Pawn file tracking for all3gna_neural structure & open-file heuristics
  const whitePawnFiles = [0, 0, 0, 0, 0, 0, 0, 0];
  const blackPawnFiles = [0, 0, 0, 0, 0, 0, 0, 0];
  const whitePawns: Array<{ r: number; c: number }> = [];
  const blackPawns: Array<{ r: number; c: number }> = [];
  const whiteRooks: number[] = [];
  const blackRooks: number[] = [];

  for (let r = 0; r < 8; r++) {
    for (let c = 0; c < 8; c++) {
      const piece = board[r][c];
      if (!piece) continue;
      if (piece.type !== 'k') {
        nonKingMaterial += PIECE_VALUES[piece.type];
      }
      if (piece.type === 'b') {
        if (piece.color === 'w') whiteBishops++;
        else blackBishops++;
      } else if (piece.type === 'p') {
        if (piece.color === 'w') {
          whitePawnFiles[c]++;
          whitePawns.push({ r, c });
        } else {
          blackPawnFiles[c]++;
          blackPawns.push({ r, c });
        }
      } else if (piece.type === 'r') {
        if (piece.color === 'w') whiteRooks.push(c);
        else blackRooks.push(c);
      }
    }
  }

  const isEndgame = nonKingMaterial <= 2600;

  for (let r = 0; r < 8; r++) {
    for (let c = 0; c < 8; c++) {
      const piece = board[r][c];
      if (!piece) continue;

      let pstWeight = 1;
      if (style === 'all3gna_neural') pstWeight = 1.2;
      else if (style === 'neural_positional') pstWeight = 1.25;
      else if (style === 'tactical_attack') pstWeight = 1.15;

      const val =
        PIECE_VALUES[piece.type] +
        Math.round(getPstValue(piece.type, piece.color, r, c, isEndgame) * pstWeight);
      score += piece.color === 'w' ? val : -val;
    }
  }

  // Bishop pair bonus
  const bishopPairBonus =
    style === 'all3gna_neural'
      ? 42
      : style === 'neural_positional' || style === 'endgame_master'
      ? 40
      : 28;
  if (whiteBishops >= 2) score += bishopPairBonus;
  if (blackBishops >= 2) score -= bishopPairBonus;

  // All3gna NNUE-inspired structural features: doubled pawns, passed pawns, open files, tempo
  if (style === 'all3gna_neural' || style === 'endgame_master') {
    for (let f = 0; f < 8; f++) {
      if (whitePawnFiles[f] > 1) score -= 14 * (whitePawnFiles[f] - 1);
      if (blackPawnFiles[f] > 1) score += 14 * (blackPawnFiles[f] - 1);
    }

    for (const wp of whitePawns) {
      const blocked = blackPawns.some(
        (bp) => Math.abs(bp.c - wp.c) <= 1 && bp.r < wp.r
      );
      if (!blocked) {
        const advancement = 7 - wp.r;
        score += 18 + advancement * 8;
      }
    }

    for (const bp of blackPawns) {
      const blocked = whitePawns.some(
        (wp) => Math.abs(wp.c - bp.c) <= 1 && wp.r > bp.r
      );
      if (!blocked) {
        const advancement = bp.r;
        score -= 18 + advancement * 8;
      }
    }

    for (const col of whiteRooks) {
      if (whitePawnFiles[col] === 0 && blackPawnFiles[col] === 0) score += 22;
      else if (whitePawnFiles[col] === 0) score += 11;
    }

    for (const col of blackRooks) {
      if (whitePawnFiles[col] === 0 && blackPawnFiles[col] === 0) score -= 22;
      else if (blackPawnFiles[col] === 0) score -= 11;
    }

    // Small tempo bonus for side to move
    score += chess.turn() === 'w' ? 10 : -10;
  }

  if (inCheck) {
    const checkBonus =
      style === 'all3gna_neural' || style === 'aggressive_initiative' || style === 'tactical_attack'
        ? 30
        : 18;
    score += chess.turn() === 'w' ? -checkBonus : checkBonus;
  }

  return score;
}

function scoreMoveOrder(move: Move): number {
  let score = 0;
  if (move.captured) {
    score += 10 * PIECE_VALUES[move.captured] - PIECE_VALUES[move.piece];
  }
  if (move.promotion) {
    score += PIECE_VALUES[move.promotion];
  }
  if (move.san.includes('#')) {
    score += 50000;
  } else if (move.san.includes('+')) {
    score += 55;
  }
  if (move.flags.includes('k') || move.flags.includes('q')) {
    score += 40;
  }
  return score;
}

function quiescence(
  chess: Chess,
  alpha: number,
  beta: number,
  maximizingWhite: boolean,
  style: EngineStyleProfile,
  qDepth: number
): number {
  const standPat = evaluateBoardCp(chess, style);
  if (qDepth <= 0) return standPat;

  if (maximizingWhite) {
    if (standPat >= beta) return beta;
    if (alpha < standPat) alpha = standPat;

    const captures = chess
      .moves({ verbose: true })
      .filter((m) => m.captured || m.promotion);
    captures.sort((a, b) => scoreMoveOrder(b) - scoreMoveOrder(a));

    for (const move of captures) {
      chess.move(move);
      const score = quiescence(chess, alpha, beta, false, style, qDepth - 1);
      chess.undo();
      if (score >= beta) return beta;
      if (score > alpha) alpha = score;
    }
    return alpha;
  } else {
    if (standPat <= alpha) return alpha;
    if (beta > standPat) beta = standPat;

    const captures = chess
      .moves({ verbose: true })
      .filter((m) => m.captured || m.promotion);
    captures.sort((a, b) => scoreMoveOrder(b) - scoreMoveOrder(a));

    for (const move of captures) {
      chess.move(move);
      const score = quiescence(chess, alpha, beta, true, style, qDepth - 1);
      chess.undo();
      if (score <= alpha) return alpha;
      if (score < beta) beta = score;
    }
    return beta;
  }
}

function alphaBeta(
  chess: Chess,
  depth: number,
  alpha: number,
  beta: number,
  maximizingWhite: boolean,
  style: EngineStyleProfile,
  useQuiescence: boolean,
  tt?: Map<string, { depth: number; score: number }>
): number {
  if (chess.inCheck() && chess.isCheckmate()) {
    return maximizingWhite ? -99999 - depth : 99999 + depth;
  }
  if (chess.isInsufficientMaterial() || chess.isThreefoldRepetition()) {
    return 0;
  }

  const ttKey = tt ? `${chess.fen().split(' ').slice(0, 4).join(' ')}|${depth}` : '';
  if (tt && ttKey) {
    const cached = tt.get(ttKey);
    if (cached && cached.depth >= depth) {
      return cached.score;
    }
  }

  if (depth <= 0) {
    const qDepth = style === 'all3gna_neural' ? 3 : 2;
    return useQuiescence
      ? quiescence(chess, alpha, beta, maximizingWhite, style, qDepth)
      : evaluateBoardCp(chess, style);
  }

  const moves = chess.moves({ verbose: true });
  if (moves.length === 0) return 0; // Stalemate
  moves.sort((a, b) => scoreMoveOrder(b) - scoreMoveOrder(a));

  if (maximizingWhite) {
    let maxEval = -Infinity;
    for (const move of moves) {
      chess.move(move);
      const ev = alphaBeta(chess, depth - 1, alpha, beta, false, style, useQuiescence, tt);
      chess.undo();
      if (ev > maxEval) maxEval = ev;
      if (ev > alpha) alpha = ev;
      if (beta <= alpha) break;
    }
    if (tt && tt.size < 6000) tt.set(ttKey, { depth, score: maxEval });
    return maxEval;
  } else {
    let minEval = Infinity;
    for (const move of moves) {
      chess.move(move);
      const ev = alphaBeta(chess, depth - 1, alpha, beta, true, style, useQuiescence, tt);
      chess.undo();
      if (ev < minEval) minEval = ev;
      if (ev < beta) beta = ev;
      if (beta <= alpha) break;
    }
    if (tt && tt.size < 6000) tt.set(ttKey, { depth, score: minEval });
    return minEval;
  }
}

export interface BotPickOptions {
  depth?: number;
  rating?: number;
  style?: EngineStyleProfile;
}

export function pickBestMove(
  fen: string,
  depthOrOptions: number | BotPickOptions = 2
): Move | null {
  const opts: BotPickOptions =
    typeof depthOrOptions === 'number' ? { depth: depthOrOptions } : depthOrOptions;
  const style = opts.style ?? 'nnue_balanced';
  const depth = opts.depth ?? (style === 'all3gna_neural' ? 3 : 2);
  const rating = opts.rating ?? 1850;
  const useQuiescence = rating >= 2000 || depth >= 3;

  const chess = new Chess(fen);
  const moves = chess.moves({ verbose: true });
  if (moves.length === 0) return null;

  moves.sort((a, b) => scoreMoveOrder(b) - scoreMoveOrder(a));
  const maximizingWhite = chess.turn() === 'w';
  const tt = style === 'all3gna_neural' ? new Map<string, { depth: number; score: number }>() : undefined;

  const scored: Array<{ move: Move; score: number }> = [];
  for (const move of moves) {
    chess.move(move);
    const ev = alphaBeta(
      chess,
      Math.max(depth - 1, 0),
      -Infinity,
      Infinity,
      !maximizingWhite,
      style,
      useQuiescence,
      tt
    );
    chess.undo();
    scored.push({ move, score: ev });
  }

  scored.sort((a, b) => (maximizingWhite ? b.score - a.score : a.score - b.score));

  // Calibrated imperfection for lower-rated human profiles (< 1600)
  if (rating < 800 && scored.length > 2) {
    const poolSize = Math.min(scored.length, 6);
    const pickIdx = Math.floor(Math.random() * poolSize);
    return scored[pickIdx].move;
  }
  if (rating < 1300 && scored.length > 1) {
    const poolSize = Math.min(scored.length, 3);
    const pickIdx = Math.random() < 0.65 ? 0 : Math.floor(Math.random() * poolSize);
    return scored[pickIdx].move;
  }
  if (rating < 1700 && scored.length > 1 && Math.random() < 0.18) {
    return scored[1].move;
  }

  // Among near-identical top scores, pick slightly variably for human-like variety
  const topScore = scored[0].score;
  const tiedTop = scored.filter((item) => Math.abs(item.score - topScore) <= 6);
  return tiedTop[Math.floor(Math.random() * tiedTop.length)].move;
}

export interface EngineCandidateLine {
  san: string;
  evalCp: number;
  continuation: string[];
}

export function analyzeTopLines(
  fen: string,
  depth = 2,
  count = 3,
  style: EngineStyleProfile = 'nnue_balanced'
): EngineCandidateLine[] {
  const chess = new Chess(fen);
  const moves = chess.moves({ verbose: true });
  if (moves.length === 0) return [];

  moves.sort((a, b) => scoreMoveOrder(b) - scoreMoveOrder(a));
  const maximizingWhite = chess.turn() === 'w';

  const results: Array<{ move: Move; evalCp: number }> = [];
  for (const move of moves.slice(0, 14)) {
    chess.move(move);
    const ev = alphaBeta(
      chess,
      Math.max(depth - 1, 0),
      -Infinity,
      Infinity,
      !maximizingWhite,
      style,
      true
    );
    chess.undo();
    results.push({ move, evalCp: ev });
  }

  results.sort((a, b) => (maximizingWhite ? b.evalCp - a.evalCp : a.evalCp - b.evalCp));

  return results.slice(0, count).map(({ move, evalCp }) => {
    const sim = new Chess(fen);
    sim.move(move);
    const continuation: string[] = [move.san];
    for (let ply = 0; ply < 2; ply++) {
      if (sim.isGameOver()) break;
      const reply = pickBestMove(sim.fen(), { depth: 1, rating: 2600, style });
      if (!reply) break;
      sim.move(reply);
      continuation.push(reply.san);
    }
    return {
      san: move.san,
      evalCp,
      continuation,
    };
  });
}

export interface CapturedSummary {
  whiteCapturedSymbols: string[];
  blackCapturedSymbols: string[];
  advantageWhite: number;
}

const STARTING_COUNTS: Record<PieceSymbol, number> = {
  q: 1,
  r: 2,
  b: 2,
  n: 2,
  p: 8,
  k: 1,
};

const WHITE_CAPTURED_GLYPHS: Record<Exclude<PieceSymbol, 'k'>, string> = {
  q: '♛',
  r: '♜',
  b: '♝',
  n: '♞',
  p: '♟',
};

const BLACK_CAPTURED_GLYPHS: Record<Exclude<PieceSymbol, 'k'>, string> = {
  q: '♕',
  r: '♖',
  b: '♗',
  n: '♘',
  p: '♙',
};

const MATERIAL_PTS: Record<Exclude<PieceSymbol, 'k'>, number> = {
  q: 9,
  r: 5,
  b: 3,
  n: 3,
  p: 1,
};

export function computeCapturedMaterial(fen: string): CapturedSummary {
  const chess = new Chess(fen);
  const board = chess.board();

  const onBoardWhite: Record<PieceSymbol, number> = { q: 0, r: 0, b: 0, n: 0, p: 0, k: 0 };
  const onBoardBlack: Record<PieceSymbol, number> = { q: 0, r: 0, b: 0, n: 0, p: 0, k: 0 };

  for (let r = 0; r < 8; r++) {
    for (let c = 0; c < 8; c++) {
      const piece = board[r][c];
      if (!piece) continue;
      if (piece.color === 'w') onBoardWhite[piece.type]++;
      else onBoardBlack[piece.type]++;
    }
  }

  const whiteCapturedSymbols: string[] = [];
  const blackCapturedSymbols: string[] = [];
  let whiteMat = 0;
  let blackMat = 0;

  const order: Array<Exclude<PieceSymbol, 'k'>> = ['q', 'r', 'b', 'n', 'p'];
  for (const type of order) {
    whiteMat += onBoardWhite[type] * MATERIAL_PTS[type];
    blackMat += onBoardBlack[type] * MATERIAL_PTS[type];

    const missingBlack = Math.max(0, STARTING_COUNTS[type] - onBoardBlack[type]);
    for (let i = 0; i < missingBlack; i++) {
      whiteCapturedSymbols.push(WHITE_CAPTURED_GLYPHS[type]);
    }

    const missingWhite = Math.max(0, STARTING_COUNTS[type] - onBoardWhite[type]);
    for (let i = 0; i < missingWhite; i++) {
      blackCapturedSymbols.push(BLACK_CAPTURED_GLYPHS[type]);
    }
  }

  return {
    whiteCapturedSymbols,
    blackCapturedSymbols,
    advantageWhite: whiteMat - blackMat,
  };
}
