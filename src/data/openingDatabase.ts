import { Chess } from 'chess.js';

export interface OpeningMoveStat {
  san: string;
  games: number;
  whiteWinPct: number;
  drawPct: number;
  blackWinPct: number;
  avgRating: number;
  note?: string;
}

export interface OpeningNode {
  eco: string;
  name: string;
  summary: string;
  totalGames: number;
  moves: OpeningMoveStat[];
}

export interface OpeningPreset {
  id: string;
  eco: string;
  name: string;
  family: '1. e4' | '1. d4' | 'Flank';
  line: string[];
  description: string;
  whiteWinPct: number;
  drawPct: number;
  blackWinPct: number;
  games: number;
}

/**
 * Normalizes a FEN string to its position + turn + castling key so transpositions
 * (e.g., 1. d4 Nf6 2. c4 e6 vs 1. d4 e6 2. c4 Nf6) share GM statistics seamlessly.
 */
export function normalizeOpeningFen(fen: string): string {
  const parts = fen.split(' ');
  return `${parts[0]} ${parts[1]} ${parts[2]}`;
}

function fenAfter(moves: string[]): string {
  const chess = new Chess();
  for (const m of moves) {
    chess.move(m);
  }
  return normalizeOpeningFen(chess.fen());
}

export const OPENING_PRESETS: OpeningPreset[] = [
  {
    id: 'ruy-lopez',
    eco: 'C65',
    name: 'Ruy Lopez (Spanish Game)',
    family: '1. e4',
    line: ['e4', 'e5', 'Nf3', 'Nc6', 'Bb5'],
    description: 'Pressures the c6 knight defending e5, creating lasting strategic tension.',
    whiteWinPct: 37,
    drawPct: 38,
    blackWinPct: 25,
    games: 92450,
  },
  {
    id: 'sicilian-najdorf',
    eco: 'B90',
    name: 'Sicilian Defense: Najdorf',
    family: '1. e4',
    line: ['e4', 'c5', 'Nf3', 'd6', 'd4', 'cxd4', 'Nxd4', 'Nf6', 'Nc3', 'a6'],
    description: 'The sharpest asymmetrical battleground at grandmaster level.',
    whiteWinPct: 36,
    drawPct: 35,
    blackWinPct: 29,
    games: 118400,
  },
  {
    id: 'italian-giuoco',
    eco: 'C50',
    name: 'Italian Game: Giuoco Piano',
    family: '1. e4',
    line: ['e4', 'e5', 'Nf3', 'Nc6', 'Bc4', 'Bc5'],
    description: 'Classical piece harmony aiming at the center and f7.',
    whiteWinPct: 35,
    drawPct: 39,
    blackWinPct: 26,
    games: 74120,
  },
  {
    id: 'french-defense',
    eco: 'C00',
    name: 'French Defense',
    family: '1. e4',
    line: ['e4', 'e6', 'd4', 'd5'],
    description: 'Solid pawn chain counterattacking White’s d4 center.',
    whiteWinPct: 37,
    drawPct: 36,
    blackWinPct: 27,
    games: 63800,
  },
  {
    id: 'caro-kann',
    eco: 'B12',
    name: 'Caro-Kann Defense',
    family: '1. e4',
    line: ['e4', 'c6', 'd4', 'd5'],
    description: 'Resilient central defense keeping the light-squared bishop free.',
    whiteWinPct: 35,
    drawPct: 40,
    blackWinPct: 25,
    games: 58300,
  },
  {
    id: 'qgd-orthodox',
    eco: 'D37',
    name: "Queen's Gambit Declined",
    family: '1. d4',
    line: ['d4', 'd5', 'c4', 'e6', 'Nc3', 'Nf6', 'Bg5', 'Be7'],
    description: 'Classical d5 foothold with harmonious kingside development.',
    whiteWinPct: 34,
    drawPct: 44,
    blackWinPct: 22,
    games: 109600,
  },
  {
    id: 'kings-indian',
    eco: 'E60',
    name: "King's Indian Defense",
    family: '1. d4',
    line: ['d4', 'Nf6', 'c4', 'g6', 'Nc3', 'Bg7'],
    description: 'Hypermodern counterattack allowing White a broad center before striking with ...e5.',
    whiteWinPct: 39,
    drawPct: 33,
    blackWinPct: 28,
    games: 67940,
  },
  {
    id: 'london-system',
    eco: 'D02',
    name: 'London System',
    family: '1. d4',
    line: ['d4', 'd5', 'Nf3', 'Nf6', 'Bf4'],
    description: 'Dependable pyramid structure with early dark-squared bishop development.',
    whiteWinPct: 34,
    drawPct: 41,
    blackWinPct: 25,
    games: 46200,
  },
  {
    id: 'english-opening',
    eco: 'A20',
    name: 'English Opening',
    family: 'Flank',
    line: ['c4', 'e5', 'Nc3', 'Nf6'],
    description: 'Reversed Sicilian fighting for d5 control from the c-file.',
    whiteWinPct: 35,
    drawPct: 42,
    blackWinPct: 23,
    games: 54700,
  },
  {
    id: 'reti-opening',
    eco: 'A04',
    name: 'Réti Opening',
    family: 'Flank',
    line: ['Nf3', 'd5', 'c4'],
    description: 'Flexible hypermodern flank pressure on the central d5 pawn.',
    whiteWinPct: 34,
    drawPct: 43,
    blackWinPct: 23,
    games: 49850,
  },
];

// Build FEN-indexed Grandmaster Statistics Tree
const RAW_TREE: Array<{ path: string[]; node: OpeningNode }> = [
  {
    path: [],
    node: {
      eco: 'A00',
      name: 'Starting Position',
      summary: 'Grandmaster database across 1.24M classical & rapid master games.',
      totalGames: 1240800,
      moves: [
        { san: 'e4', games: 562400, whiteWinPct: 38, drawPct: 36, blackWinPct: 26, avgRating: 2638, note: "King's Pawn" },
        { san: 'd4', games: 431200, whiteWinPct: 37, drawPct: 40, blackWinPct: 23, avgRating: 2652, note: "Queen's Pawn" },
        { san: 'c4', games: 128900, whiteWinPct: 36, drawPct: 41, blackWinPct: 23, avgRating: 2644, note: 'English Opening' },
        { san: 'Nf3', games: 104300, whiteWinPct: 35, drawPct: 42, blackWinPct: 23, avgRating: 2649, note: 'Réti / Zukertort' },
        { san: 'g3', games: 14000, whiteWinPct: 34, drawPct: 40, blackWinPct: 26, avgRating: 2610, note: 'Benko / Fianchetto' },
      ],
    },
  },
  {
    path: ['e4'],
    node: {
      eco: 'B00',
      name: "King's Pawn Opening",
      summary: 'White claims e4 and opens diagonals for Queen and f1-Bishop.',
      totalGames: 562400,
      moves: [
        { san: 'c5', games: 248100, whiteWinPct: 36, drawPct: 35, blackWinPct: 29, avgRating: 2648, note: 'Sicilian Defense' },
        { san: 'e5', games: 164500, whiteWinPct: 37, drawPct: 39, blackWinPct: 24, avgRating: 2655, note: 'Open Game' },
        { san: 'e6', games: 69400, whiteWinPct: 38, drawPct: 36, blackWinPct: 26, avgRating: 2622, note: 'French Defense' },
        { san: 'c6', games: 58300, whiteWinPct: 35, drawPct: 40, blackWinPct: 25, avgRating: 2635, note: 'Caro-Kann Defense' },
        { san: 'd6', games: 14200, whiteWinPct: 41, drawPct: 33, blackWinPct: 26, avgRating: 2608, note: 'Pirc Defense' },
      ],
    },
  },
  {
    path: ['e4', 'e5'],
    node: {
      eco: 'C20',
      name: "King's Pawn Game",
      summary: 'Symmetrical central tension.',
      totalGames: 164500,
      moves: [
        { san: 'Nf3', games: 149200, whiteWinPct: 37, drawPct: 39, blackWinPct: 24, avgRating: 2658, note: 'King’s Knight' },
        { san: 'Bc4', games: 9400, whiteWinPct: 35, drawPct: 38, blackWinPct: 27, avgRating: 2618, note: "Bishop's Opening" },
        { san: 'Nc3', games: 4100, whiteWinPct: 34, drawPct: 37, blackWinPct: 29, avgRating: 2595, note: 'Vienna Game' },
      ],
    },
  },
  {
    path: ['e4', 'e5', 'Nf3'],
    node: {
      eco: 'C40',
      name: "King's Knight Opening",
      summary: 'White attacks e5 immediately.',
      totalGames: 149200,
      moves: [
        { san: 'Nc6', games: 126400, whiteWinPct: 37, drawPct: 39, blackWinPct: 24, avgRating: 2659 },
        { san: 'Nf6', games: 18900, whiteWinPct: 31, drawPct: 50, blackWinPct: 19, avgRating: 2682, note: 'Petrov Defense' },
        { san: 'd6', games: 3900, whiteWinPct: 43, drawPct: 35, blackWinPct: 22, avgRating: 2588, note: 'Philidor Defense' },
      ],
    },
  },
  {
    path: ['e4', 'e5', 'Nf3', 'Nc6'],
    node: {
      eco: 'C44',
      name: 'Open Game · 2...Nc6',
      summary: 'Main crossroads between Spanish, Italian, and Scotch.',
      totalGames: 126400,
      moves: [
        { san: 'Bb5', games: 76200, whiteWinPct: 37, drawPct: 40, blackWinPct: 23, avgRating: 2672, note: 'Ruy Lopez' },
        { san: 'Bc4', games: 34100, whiteWinPct: 36, drawPct: 38, blackWinPct: 26, avgRating: 2648, note: 'Italian Game' },
        { san: 'd4', games: 14200, whiteWinPct: 38, drawPct: 37, blackWinPct: 25, avgRating: 2636, note: 'Scotch Game' },
      ],
    },
  },
  {
    path: ['e4', 'e5', 'Nf3', 'Nc6', 'Bb5'],
    node: {
      eco: 'C60',
      name: 'Ruy Lopez (Spanish Game)',
      summary: 'One of the deepest strategic openings in grandmaster history.',
      totalGames: 76200,
      moves: [
        { san: 'a6', games: 49800, whiteWinPct: 38, drawPct: 39, blackWinPct: 23, avgRating: 2668, note: 'Morphy Defense' },
        { san: 'Nf6', games: 21400, whiteWinPct: 30, drawPct: 51, blackWinPct: 19, avgRating: 2694, note: 'Berlin Defense' },
        { san: 'Bc5', games: 2800, whiteWinPct: 40, drawPct: 35, blackWinPct: 25, avgRating: 2612, note: 'Classical Defense' },
      ],
    },
  },
  {
    path: ['e4', 'e5', 'Nf3', 'Nc6', 'Bb5', 'a6'],
    node: {
      eco: 'C70',
      name: 'Ruy Lopez: Morphy Defense',
      summary: 'Black questions the Spanish bishop immediately.',
      totalGames: 49800,
      moves: [
        { san: 'Ba4', games: 45200, whiteWinPct: 38, drawPct: 39, blackWinPct: 23, avgRating: 2671 },
        { san: 'Bxc6', games: 4600, whiteWinPct: 34, drawPct: 44, blackWinPct: 22, avgRating: 2640, note: 'Exchange Variation' },
      ],
    },
  },
  {
    path: ['e4', 'e5', 'Nf3', 'Nc6', 'Bc4'],
    node: {
      eco: 'C50',
      name: 'Italian Game',
      summary: 'White develops the bishop to its most active diagonal.',
      totalGames: 34100,
      moves: [
        { san: 'Bc5', games: 21900, whiteWinPct: 35, drawPct: 39, blackWinPct: 26, avgRating: 2652, note: 'Giuoco Piano' },
        { san: 'Nf6', games: 11200, whiteWinPct: 38, drawPct: 36, blackWinPct: 26, avgRating: 2644, note: 'Two Knights Defense' },
      ],
    },
  },
  {
    path: ['e4', 'e5', 'Nf3', 'Nc6', 'Bc4', 'Bc5'],
    node: {
      eco: 'C50',
      name: 'Italian Game: Giuoco Piano',
      summary: 'Quiet build-up with c3/d3 or sharp c3/d4 central push.',
      totalGames: 21900,
      moves: [
        { san: 'c3', games: 12400, whiteWinPct: 36, drawPct: 39, blackWinPct: 25, avgRating: 2658, note: 'Main Line' },
        { san: 'd3', games: 6800, whiteWinPct: 35, drawPct: 40, blackWinPct: 25, avgRating: 2662, note: 'Giuoco Pianissimo' },
        { san: 'O-O', games: 2700, whiteWinPct: 34, drawPct: 38, blackWinPct: 28, avgRating: 2624 },
      ],
    },
  },
  {
    path: ['e4', 'c5'],
    node: {
      eco: 'B20',
      name: 'Sicilian Defense',
      summary: 'Black’s highest-scoring asymmetrical response to 1. e4.',
      totalGames: 248100,
      moves: [
        { san: 'Nf3', games: 204500, whiteWinPct: 36, drawPct: 35, blackWinPct: 29, avgRating: 2654, note: 'Open Sicilian' },
        { san: 'Nc3', games: 21400, whiteWinPct: 34, drawPct: 36, blackWinPct: 30, avgRating: 2615, note: 'Closed Sicilian' },
        { san: 'c3', games: 15800, whiteWinPct: 35, drawPct: 37, blackWinPct: 28, avgRating: 2608, note: 'Alapin Variation' },
      ],
    },
  },
  {
    path: ['e4', 'c5', 'Nf3'],
    node: {
      eco: 'B27',
      name: 'Sicilian Defense: Open Track',
      summary: 'Black chooses between d6 (Najdorf/Dragon), Nc6, or e6.',
      totalGames: 204500,
      moves: [
        { san: 'd6', games: 109400, whiteWinPct: 37, drawPct: 35, blackWinPct: 28, avgRating: 2658 },
        { san: 'Nc6', games: 52800, whiteWinPct: 36, drawPct: 35, blackWinPct: 29, avgRating: 2648 },
        { san: 'e6', games: 41200, whiteWinPct: 35, drawPct: 36, blackWinPct: 29, avgRating: 2645 },
      ],
    },
  },
  {
    path: ['e4', 'c5', 'Nf3', 'd6'],
    node: {
      eco: 'B50',
      name: 'Sicilian Defense: 2...d6',
      summary: 'White almost always breaks the center with 3. d4.',
      totalGames: 109400,
      moves: [
        { san: 'd4', games: 96200, whiteWinPct: 37, drawPct: 34, blackWinPct: 29, avgRating: 2660 },
        { san: 'Bb5+', games: 11800, whiteWinPct: 34, drawPct: 40, blackWinPct: 26, avgRating: 2646, note: 'Moscow Variation' },
      ],
    },
  },
  {
    path: ['e4', 'c5', 'Nf3', 'd6', 'd4'],
    node: {
      eco: 'B54',
      name: 'Open Sicilian: 3. d4',
      summary: 'Black captures to open the c-file.',
      totalGames: 96200,
      moves: [
        { san: 'cxd4', games: 95900, whiteWinPct: 37, drawPct: 34, blackWinPct: 29, avgRating: 2660 },
      ],
    },
  },
  {
    path: ['e4', 'c5', 'Nf3', 'd6', 'd4', 'cxd4'],
    node: {
      eco: 'B54',
      name: 'Open Sicilian: 3...cxd4',
      summary: 'White recaptures cleanly with the knight.',
      totalGames: 95900,
      moves: [{ san: 'Nxd4', games: 94800, whiteWinPct: 37, drawPct: 34, blackWinPct: 29, avgRating: 2661 }],
    },
  },
  {
    path: ['e4', 'c5', 'Nf3', 'd6', 'd4', 'cxd4', 'Nxd4'],
    node: {
      eco: 'B56',
      name: 'Open Sicilian: 4. Nxd4',
      summary: 'Black attacks e4 immediately.',
      totalGames: 94800,
      moves: [{ san: 'Nf6', games: 92400, whiteWinPct: 37, drawPct: 34, blackWinPct: 29, avgRating: 2662 }],
    },
  },
  {
    path: ['e4', 'c5', 'Nf3', 'd6', 'd4', 'cxd4', 'Nxd4', 'Nf6'],
    node: {
      eco: 'B56',
      name: 'Open Sicilian: 4...Nf6',
      summary: 'White defends e4 with Nc3.',
      totalGames: 92400,
      moves: [{ san: 'Nc3', games: 89600, whiteWinPct: 37, drawPct: 34, blackWinPct: 29, avgRating: 2664 }],
    },
  },
  {
    path: ['e4', 'c5', 'Nf3', 'd6', 'd4', 'cxd4', 'Nxd4', 'Nf6', 'Nc3'],
    node: {
      eco: 'B90',
      name: 'Sicilian Defense: 5. Nc3',
      summary: 'Najdorf (5...a6) leads the GM repertoire.',
      totalGames: 89600,
      moves: [
        { san: 'a6', games: 59400, whiteWinPct: 36, drawPct: 35, blackWinPct: 29, avgRating: 2676, note: 'Najdorf' },
        { san: 'Nc6', games: 15800, whiteWinPct: 39, drawPct: 33, blackWinPct: 28, avgRating: 2642, note: 'Classical / Richter-Rauzer' },
        { san: 'e6', games: 9200, whiteWinPct: 38, drawPct: 34, blackWinPct: 28, avgRating: 2648, note: 'Scheveningen' },
        { san: 'g6', games: 5200, whiteWinPct: 40, drawPct: 31, blackWinPct: 29, avgRating: 2628, note: 'Dragon' },
      ],
    },
  },
  {
    path: ['e4', 'c5', 'Nf3', 'd6', 'd4', 'cxd4', 'Nxd4', 'Nf6', 'Nc3', 'a6'],
    node: {
      eco: 'B90',
      name: 'Sicilian Najdorf',
      summary: 'The flagship of dynamic GM chess with multiple White setups.',
      totalGames: 59400,
      moves: [
        { san: 'Be3', games: 19200, whiteWinPct: 36, drawPct: 35, blackWinPct: 29, avgRating: 2681, note: 'English Attack' },
        { san: 'Bg5', games: 16400, whiteWinPct: 37, drawPct: 35, blackWinPct: 28, avgRating: 2678, note: 'Main Line' },
        { san: 'Be2', games: 10800, whiteWinPct: 35, drawPct: 38, blackWinPct: 27, avgRating: 2670, note: 'Opocensky' },
        { san: 'h3', games: 6900, whiteWinPct: 35, drawPct: 37, blackWinPct: 28, avgRating: 2685, note: 'Adams Attack' },
      ],
    },
  },
  {
    path: ['e4', 'e6'],
    node: {
      eco: 'C00',
      name: 'French Defense',
      summary: 'Black prepares ...d5.',
      totalGames: 69400,
      moves: [{ san: 'd4', games: 64100, whiteWinPct: 38, drawPct: 36, blackWinPct: 26, avgRating: 2624 }],
    },
  },
  {
    path: ['e4', 'e6', 'd4'],
    node: {
      eco: 'C00',
      name: 'French Defense: 2. d4',
      summary: 'Black challenges e4.',
      totalGames: 64100,
      moves: [{ san: 'd5', games: 63800, whiteWinPct: 38, drawPct: 36, blackWinPct: 26, avgRating: 2624 }],
    },
  },
  {
    path: ['e4', 'e6', 'd4', 'd5'],
    node: {
      eco: 'C01',
      name: 'French Defense: Main Tabiya',
      summary: 'Nc3, Nd2 (Tarrasch), and e5 (Advance) are the top three GM lines.',
      totalGames: 63800,
      moves: [
        { san: 'Nc3', games: 28400, whiteWinPct: 38, drawPct: 36, blackWinPct: 26, avgRating: 2642, note: 'Paulsen / Winawer' },
        { san: 'Nd2', games: 18600, whiteWinPct: 37, drawPct: 39, blackWinPct: 24, avgRating: 2636, note: 'Tarrasch' },
        { san: 'e5', games: 12400, whiteWinPct: 38, drawPct: 33, blackWinPct: 29, avgRating: 2610, note: 'Advance Variation' },
      ],
    },
  },
  {
    path: ['e4', 'c6'],
    node: {
      eco: 'B10',
      name: 'Caro-Kann Defense',
      summary: 'Preparing ...d5 with c6.',
      totalGames: 58300,
      moves: [{ san: 'd4', games: 51900, whiteWinPct: 35, drawPct: 40, blackWinPct: 25, avgRating: 2638 }],
    },
  },
  {
    path: ['e4', 'c6', 'd4', 'd5'],
    node: {
      eco: 'B12',
      name: 'Caro-Kann Defense: 2...d5',
      summary: 'Classical Nc3, Advance e5, and Exchange exd5.',
      totalGames: 51400,
      moves: [
        { san: 'Nc3', games: 22100, whiteWinPct: 36, drawPct: 40, blackWinPct: 24, avgRating: 2652, note: 'Classical' },
        { san: 'e5', games: 18900, whiteWinPct: 36, drawPct: 37, blackWinPct: 27, avgRating: 2646, note: 'Advance Variation' },
        { san: 'exd5', games: 7400, whiteWinPct: 32, drawPct: 44, blackWinPct: 24, avgRating: 2628, note: 'Exchange Variation' },
      ],
    },
  },
  {
    path: ['d4'],
    node: {
      eco: 'A40',
      name: "Queen's Pawn Opening",
      summary: 'Solid territorial control over d4 and e5.',
      totalGames: 431200,
      moves: [
        { san: 'Nf6', games: 238900, whiteWinPct: 37, drawPct: 40, blackWinPct: 23, avgRating: 2662, note: 'Indian Defenses' },
        { san: 'd5', games: 158400, whiteWinPct: 36, drawPct: 42, blackWinPct: 22, avgRating: 2648, note: 'Closed Game' },
        { san: 'e6', games: 18200, whiteWinPct: 36, drawPct: 39, blackWinPct: 25, avgRating: 2630 },
        { san: 'f5', games: 9400, whiteWinPct: 41, drawPct: 33, blackWinPct: 26, avgRating: 2612, note: 'Dutch Defense' },
      ],
    },
  },
  {
    path: ['d4', 'd5'],
    node: {
      eco: 'D00',
      name: 'Closed Game (1. d4 d5)',
      summary: 'Queen’s Gambit (2. c4) and London System (2. Nf3 / 2. Bf4).',
      totalGames: 158400,
      moves: [
        { san: 'c4', games: 132600, whiteWinPct: 36, drawPct: 43, blackWinPct: 21, avgRating: 2655, note: "Queen's Gambit" },
        { san: 'Nf3', games: 19200, whiteWinPct: 35, drawPct: 41, blackWinPct: 24, avgRating: 2635, note: 'London / Colle' },
        { san: 'Bf4', games: 5400, whiteWinPct: 34, drawPct: 41, blackWinPct: 25, avgRating: 2620, note: 'London System' },
      ],
    },
  },
  {
    path: ['d4', 'd5', 'Nf3'],
    node: {
      eco: 'D02',
      name: 'Queen’s Pawn: 2. Nf3',
      summary: 'Flexible knight move before committing c4 or Bf4.',
      totalGames: 19200,
      moves: [
        { san: 'Nf6', games: 14100, whiteWinPct: 35, drawPct: 41, blackWinPct: 24, avgRating: 2638 },
        { san: 'e6', games: 3200, whiteWinPct: 36, drawPct: 40, blackWinPct: 24, avgRating: 2625 },
      ],
    },
  },
  {
    path: ['d4', 'd5', 'Nf3', 'Nf6'],
    node: {
      eco: 'D02',
      name: 'Queen’s Pawn: 2...Nf6',
      summary: 'White chooses between Bf4 (London) or c4 (QGD/Slav).',
      totalGames: 14100,
      moves: [
        { san: 'Bf4', games: 7800, whiteWinPct: 34, drawPct: 41, blackWinPct: 25, avgRating: 2642, note: 'London System' },
        { san: 'c4', games: 5200, whiteWinPct: 36, drawPct: 43, blackWinPct: 21, avgRating: 2650 },
      ],
    },
  },
  {
    path: ['d4', 'd5', 'c4'],
    node: {
      eco: 'D06',
      name: "Queen's Gambit",
      summary: 'White offers the c-pawn to deflect Black’s central d5 pawn.',
      totalGames: 132600,
      moves: [
        { san: 'e6', games: 68400, whiteWinPct: 34, drawPct: 44, blackWinPct: 22, avgRating: 2662, note: "Queen's Gambit Declined" },
        { san: 'c6', games: 49200, whiteWinPct: 35, drawPct: 43, blackWinPct: 22, avgRating: 2655, note: 'Slav Defense' },
        { san: 'dxc4', games: 12100, whiteWinPct: 37, drawPct: 41, blackWinPct: 22, avgRating: 2644, note: "Queen's Gambit Accepted" },
      ],
    },
  },
  {
    path: ['d4', 'd5', 'c4', 'e6'],
    node: {
      eco: 'D30',
      name: "Queen's Gambit Declined",
      summary: 'Rock-solid classical defense.',
      totalGames: 68400,
      moves: [
        { san: 'Nc3', games: 38200, whiteWinPct: 35, drawPct: 44, blackWinPct: 21, avgRating: 2664 },
        { san: 'Nf3', games: 28100, whiteWinPct: 34, drawPct: 45, blackWinPct: 21, avgRating: 2668 },
      ],
    },
  },
  {
    path: ['d4', 'd5', 'c4', 'e6', 'Nc3'],
    node: {
      eco: 'D35',
      name: "Queen's Gambit Declined: 3. Nc3",
      summary: 'Main continuation Nf6 or Be7.',
      totalGames: 38200,
      moves: [
        { san: 'Nf6', games: 29400, whiteWinPct: 35, drawPct: 44, blackWinPct: 21, avgRating: 2666 },
        { san: 'Be7', games: 6200, whiteWinPct: 34, drawPct: 45, blackWinPct: 21, avgRating: 2652 },
      ],
    },
  },
  {
    path: ['d4', 'd5', 'c4', 'e6', 'Nc3', 'Nf6'],
    node: {
      eco: 'D37',
      name: 'QGD: Classical Crossroads',
      summary: 'Bg5 (Orthodox), cxd5 (Exchange), or Nf3 (3 Knights).',
      totalGames: 29400,
      moves: [
        { san: 'Bg5', games: 14800, whiteWinPct: 35, drawPct: 44, blackWinPct: 21, avgRating: 2665, note: 'Orthodox' },
        { san: 'cxd5', games: 8900, whiteWinPct: 36, drawPct: 43, blackWinPct: 21, avgRating: 2672, note: 'Exchange Variation' },
        { san: 'Nf3', games: 5200, whiteWinPct: 33, drawPct: 47, blackWinPct: 20, avgRating: 2668 },
      ],
    },
  },
  {
    path: ['d4', 'd5', 'c4', 'e6', 'Nc3', 'Nf6', 'Bg5'],
    node: {
      eco: 'D53',
      name: 'QGD: Orthodox Attack',
      summary: 'Black unpins immediately with 5...Be7.',
      totalGames: 14800,
      moves: [
        { san: 'Be7', games: 12100, whiteWinPct: 34, drawPct: 45, blackWinPct: 21, avgRating: 2666 },
        { san: 'Nbd7', games: 2100, whiteWinPct: 37, drawPct: 41, blackWinPct: 22, avgRating: 2642 },
      ],
    },
  },
  {
    path: ['d4', 'Nf6'],
    node: {
      eco: 'A45',
      name: 'Indian Defense',
      summary: 'Prevents 2. e4 while keeping central pawn structure flexible.',
      totalGames: 238900,
      moves: [
        { san: 'c4', games: 212400, whiteWinPct: 37, drawPct: 40, blackWinPct: 23, avgRating: 2666 },
        { san: 'Nf3', games: 21100, whiteWinPct: 35, drawPct: 41, blackWinPct: 24, avgRating: 2640 },
      ],
    },
  },
  {
    path: ['d4', 'Nf6', 'c4'],
    node: {
      eco: 'A50',
      name: 'Indian Game: 2. c4',
      summary: 'Branch point for Nimzo/Queen’s Indian (2...e6) vs King’s Indian/Grünfeld (2...g6).',
      totalGames: 212400,
      moves: [
        { san: 'e6', games: 132600, whiteWinPct: 35, drawPct: 44, blackWinPct: 21, avgRating: 2672, note: 'Nimzo / QID / QGD' },
        { san: 'g6', games: 67940, whiteWinPct: 39, drawPct: 34, blackWinPct: 27, avgRating: 2655, note: 'KID / Grünfeld' },
        { san: 'c5', games: 8200, whiteWinPct: 42, drawPct: 32, blackWinPct: 26, avgRating: 2618, note: 'Benoni' },
      ],
    },
  },
  {
    path: ['d4', 'Nf6', 'c4', 'g6'],
    node: {
      eco: 'E60',
      name: "King's Indian / Grünfeld Setup",
      summary: 'White develops the c3 knight.',
      totalGames: 67940,
      moves: [
        { san: 'Nc3', games: 58400, whiteWinPct: 39, drawPct: 34, blackWinPct: 27, avgRating: 2658 },
        { san: 'Nf3', games: 7900, whiteWinPct: 37, drawPct: 38, blackWinPct: 25, avgRating: 2652 },
      ],
    },
  },
  {
    path: ['d4', 'Nf6', 'c4', 'g6', 'Nc3'],
    node: {
      eco: 'E60',
      name: '3. Nc3 vs 2...g6',
      summary: 'Black chooses Grünfeld (3...d5) or King’s Indian (3...Bg7).',
      totalGames: 58400,
      moves: [
        { san: 'Bg7', games: 32600, whiteWinPct: 40, drawPct: 32, blackWinPct: 28, avgRating: 2652, note: "King's Indian Defense" },
        { san: 'd5', games: 25800, whiteWinPct: 36, drawPct: 41, blackWinPct: 23, avgRating: 2684, note: 'Grünfeld Defense' },
      ],
    },
  },
  {
    path: ['c4'],
    node: {
      eco: 'A10',
      name: 'English Opening',
      summary: 'Flank control of d5.',
      totalGames: 128900,
      moves: [
        { san: 'e5', games: 46200, whiteWinPct: 35, drawPct: 42, blackWinPct: 23, avgRating: 2648, note: 'Reversed Sicilian' },
        { san: 'Nf6', games: 41800, whiteWinPct: 36, drawPct: 42, blackWinPct: 22, avgRating: 2654 },
        { san: 'c5', games: 24900, whiteWinPct: 35, drawPct: 43, blackWinPct: 22, avgRating: 2642, note: 'Symmetrical English' },
      ],
    },
  },
  {
    path: ['c4', 'e5'],
    node: {
      eco: 'A20',
      name: 'English Opening: Reversed Sicilian',
      summary: 'White develops Nc3 or g3.',
      totalGames: 46200,
      moves: [
        { san: 'Nc3', games: 32400, whiteWinPct: 35, drawPct: 42, blackWinPct: 23, avgRating: 2651 },
        { san: 'g3', games: 10800, whiteWinPct: 36, drawPct: 41, blackWinPct: 23, avgRating: 2644 },
      ],
    },
  },
  {
    path: ['Nf3'],
    node: {
      eco: 'A04',
      name: 'Réti / Zukertort Opening',
      summary: 'Hypermodern flank development delaying central pawn commitments.',
      totalGames: 104300,
      moves: [
        { san: 'd5', games: 49850, whiteWinPct: 34, drawPct: 43, blackWinPct: 23, avgRating: 2652 },
        { san: 'Nf6', games: 38400, whiteWinPct: 35, drawPct: 43, blackWinPct: 22, avgRating: 2658 },
        { san: 'c5', games: 11200, whiteWinPct: 36, drawPct: 40, blackWinPct: 24, avgRating: 2634 },
      ],
    },
  },
  {
    path: ['Nf3', 'd5'],
    node: {
      eco: 'A06',
      name: 'Réti Opening: 1...d5',
      summary: 'White attacks d5 with 2. c4 or fianchettoes with 2. g3.',
      totalGames: 49850,
      moves: [
        { san: 'c4', games: 24100, whiteWinPct: 34, drawPct: 43, blackWinPct: 23, avgRating: 2656, note: 'Réti Gambit' },
        { san: 'd4', games: 14600, whiteWinPct: 35, drawPct: 42, blackWinPct: 23, avgRating: 2648 },
        { san: 'g3', games: 9800, whiteWinPct: 34, drawPct: 42, blackWinPct: 24, avgRating: 2650, note: "King's Indian Attack" },
      ],
    },
  },
];

export const OPENING_DATABASE: Record<string, OpeningNode> = Object.fromEntries(
  RAW_TREE.map((entry) => [fenAfter(entry.path), entry.node])
);

export interface LichessTopGame {
  id: string;
  winner: 'white' | 'black' | null;
  white: { name: string; rating: number };
  black: { name: string; rating: number };
  year?: number;
}

export interface ReplicatedOpeningEntry {
  node: OpeningNode;
  topGames: LichessTopGame[];
  source: 'lichess-masters' | 'lichess-community';
  syncedAt: string;
}

const REPLICATED_DB_KEY = 'grandsquare_replicated_opening_db_v1';

export function loadReplicatedOpeningDb(): Record<string, ReplicatedOpeningEntry> {
  try {
    const raw = localStorage.getItem(REPLICATED_DB_KEY);
    if (!raw) return {};
    return JSON.parse(raw) as Record<string, ReplicatedOpeningEntry>;
  } catch {
    return {};
  }
}

export function saveReplicatedOpeningEntry(
  fenKey: string,
  entry: ReplicatedOpeningEntry
): Record<string, ReplicatedOpeningEntry> {
  const current = loadReplicatedOpeningDb();
  const updated = { ...current, [fenKey]: entry };
  try {
    // Keep up to 120 most recent replicated nodes to stay well within localStorage limits
    const entries = Object.entries(updated);
    const trimmed =
      entries.length > 120 ? Object.fromEntries(entries.slice(-120)) : updated;
    localStorage.setItem(REPLICATED_DB_KEY, JSON.stringify(trimmed));
    return trimmed;
  } catch {
    return updated;
  }
}

interface LichessApiResponse {
  white: number;
  draws: number;
  black: number;
  opening?: { eco: string; name: string } | null;
  moves?: Array<{
    san: string;
    white: number;
    draws: number;
    black: number;
    averageRating?: number;
  }>;
  topGames?: Array<{
    id: string;
    winner?: 'white' | 'black' | null;
    white?: { name: string; rating: number };
    black?: { name: string; rating: number };
    year?: number;
  }>;
}

export async function fetchLichessOpeningStats(
  fullFen: string,
  mode: 'masters' | 'lichess'
): Promise<ReplicatedOpeningEntry> {
  const encodedFen = encodeURIComponent(fullFen);
  const endpoint =
    mode === 'masters'
      ? `https://explorer.lichess.ovh/masters?fen=${encodedFen}&moves=10&topGames=4`
      : `https://explorer.lichess.ovh/lichess?variant=standard&speeds=blitz,rapid,classical&ratings=2000,2200,2500&fen=${encodedFen}&moves=10&recentGames=4`;

  const res = await fetch(endpoint, {
    headers: { Accept: 'application/json' },
    signal: AbortSignal.timeout(5500),
  });

  if (!res.ok) {
    throw new Error(`Lichess API returned ${res.status}`);
  }

  const data = (await res.json()) as LichessApiResponse;
  const totalGames = (data.white || 0) + (data.draws || 0) + (data.black || 0);

  const moves: OpeningMoveStat[] = (data.moves ?? [])
    .map((m) => {
      const g = (m.white || 0) + (m.draws || 0) + (m.black || 0);
      if (g === 0) return null;
      const wPct = Math.round((m.white / g) * 100);
      const dPct = Math.round((m.draws / g) * 100);
      const bPct = Math.max(0, 100 - wPct - dPct);
      return {
        san: m.san,
        games: g,
        whiteWinPct: wPct,
        drawPct: dPct,
        blackWinPct: bPct,
        avgRating: m.averageRating ?? (mode === 'masters' ? 2580 : 2180),
      };
    })
    .filter((m): m is OpeningMoveStat => m !== null);

  const topGames: LichessTopGame[] = (data.topGames ?? []).slice(0, 4).map((g) => ({
    id: g.id,
    winner: g.winner ?? null,
    white: g.white ?? { name: 'White', rating: 2500 },
    black: g.black ?? { name: 'Black', rating: 2500 },
    year: g.year,
  }));

  const node: OpeningNode = {
    eco: data.opening?.eco ?? 'A00',
    name:
      data.opening?.name ??
      (mode === 'masters' ? 'Lichess Masters Position' : 'Lichess Community Position'),
    summary:
      mode === 'masters'
        ? `Live open-source Lichess Masters database (${totalGames.toLocaleString()} OTB master games).`
        : `Live open-source Lichess 2000+ rapid/blitz/classical database (${totalGames.toLocaleString()} games).`,
    totalGames,
    moves,
  };

  return {
    node,
    topGames,
    source: mode === 'masters' ? 'lichess-masters' : 'lichess-community',
    syncedAt: new Date().toLocaleTimeString('en-US', {
      hour: '2-digit',
      minute: '2-digit',
    }),
  };
}
