import { PieceSymbol } from 'chess.js';
import { EngineStyleProfile } from '../engine/chessBot';

export const AVATARS = {
  elena:
    'https://lh3.googleusercontent.com/aida/ALJJyrBJ5SmqQpU5JjEvLBkJU_ugAM0Vb9ehn0MzE2feFppsEUuEVmtuetYJyuZ7ie3QXVdKdKNov2KozIzLoq9Ol73KbB8B8qEsqKb7olNIAptfJrg5ThybmDQuwx7mVomz5bck1Cwf_KlNIeq2oduyLN-qJeS2f-ikFIgfPwrMJMz3MA_47HC8ZsvHjT_EQWILNLA6lpcyOagsA1AG1H1dnYw-ur75OdZC_YgBOjVqksHEalsttuBA5i3FFJ0A2w',
  marcus:
    'https://lh3.googleusercontent.com/aida/ALJJyrAfbHEW-5OjW9aDXMb6aAq3hUnEnuvRdUYDomgPGavWMFL5t4WSZA5Lv9OpNOCjWLo5mAqFjQ7ixeeKA5v-Q6PFxreJH5jhFVYUd-lROQn6vZwQFZogIewxZV5q_PoPa88xC1CYCvnc48OPjoY-JKGC6EyVOILs3FHNJjlSVwPSL6fdVM1WTt8kqhihcNSO07_Q53fbwR42H1AURRhkGbTqmWoHbpnzA4k3YcGtiF0a6Wgox2QUTSlWv8Xlecs',
};

export type OpponentCategory = 'best_engines' | 'beta_engines' | 'titled_masters' | 'club_players' | 'beginners_unrated';

export type NonReservedPieceLogo = 'b' | 'n' | 'p';

export function assignUserPieceLogo(seed: string): NonReservedPieceLogo {
  const pool: NonReservedPieceLogo[] = ['n', 'b', 'p'];
  let hash = 0;
  for (let i = 0; i < seed.length; i++) {
    hash = (hash * 31 + seed.charCodeAt(i)) >>> 0;
  }
  return pool[hash % pool.length];
}

export function isTopThreeReservedPiece(piece?: PieceSymbol): boolean {
  return piece === 'k' || piece === 'q' || piece === 'r';
}

export interface PlayerProfile {
  id: string;
  name: string;
  title?: string;
  rating: number;
  isUnratedDefault?: boolean;
  isGmRoster?: boolean;
  gmRank?: number;
  pieceLogo: PieceSymbol;
  country: string;
  avatar?: string;
  botDepth: number;
  engineStyle: EngineStyleProfile;
  category: OpponentCategory;
  style: string;
  badgeLabel: string;
  online: boolean;
  recentForm: string;
}

export type GlobalChatChannel = 'global' | 'gm_only' | 'tactics';

export interface GlobalChatMessage {
  id: string;
  channel: GlobalChatChannel;
  senderId: string;
  senderName: string;
  rating: number;
  title?: string;
  isGm: boolean;
  pieceLogo: PieceSymbol;
  text: string;
  filteredText: string;
  wasFiltered: boolean;
  timestamp: string;
  createdAt: number;
}

export const OPPONENTS: PlayerProfile[] = [
  // Default Featured Match Opponent (matches Stitch design)
  {
    id: 'marcus',
    name: 'Marcus Chen',
    rating: 1856,
    pieceLogo: 'n',
    country: 'CA',
    avatar: AVATARS.marcus,
    botDepth: 2,
    engineStyle: 'human_calibrated',
    category: 'club_players',
    style: 'Solid positional · Queen’s Gambit specialist',
    badgeLabel: 'Club',
    online: true,
    recentForm: 'W · D · W · W · L',
  },

  // Ranked Grandmaster Bot & Engine Roster (#1 Jesus = King, #2 Magnus Carlsen = Queen, #3 All 3gna = Rook)
  {
    id: 'gm-jesus',
    name: 'Jesus',
    title: 'GM',
    rating: 3820,
    isGmRoster: true,
    gmRank: 1,
    pieceLogo: 'k',
    country: 'GM',
    botDepth: 3,
    engineStyle: 'all3gna_neural',
    category: 'best_engines',
    style: '#1 Supreme Grandmaster · Omniscient tactical calculation & flawless endgame precision',
    badgeLabel: '#1 Strongest GM',
    online: true,
    recentForm: 'W · W · W · W · W',
  },
  {
    id: 'gm-magnus',
    name: 'Magnus Carlsen',
    title: 'GM',
    rating: 3720,
    isGmRoster: true,
    gmRank: 2,
    pieceLogo: 'q',
    country: 'NO',
    botDepth: 3,
    engineStyle: 'all3gna_neural',
    category: 'best_engines',
    style: '#2 World Champion GM · Relentless endgame squeeze & universal intuition',
    badgeLabel: '#2 Grandmaster',
    online: true,
    recentForm: 'W · W · W · D · W',
  },
  {
    id: 'all3gna',
    name: 'All 3gna',
    title: 'GM',
    rating: 3680,
    isGmRoster: true,
    gmRank: 3,
    pieceLogo: 'r',
    country: 'GM',
    botDepth: 3,
    engineStyle: 'all3gna_neural',
    category: 'best_engines',
    style: '#3 Signature Grandmaster Engine · Passed-pawn, open-file & 3-ply quiescence neural search',
    badgeLabel: '#3 Flagship GM',
    online: true,
    recentForm: 'W · W · W · W · W',
  },
  {
    id: 'stockfish-17',
    name: 'Stockfish 17 NNUE',
    title: 'GM',
    rating: 3630,
    pieceLogo: 'b',
    country: 'ENG',
    botDepth: 3,
    engineStyle: 'nnue_balanced',
    category: 'best_engines',
    style: 'NNUE multi-PV deep tactical precision engine',
    badgeLabel: 'GM Engine',
    online: true,
    recentForm: 'W · W · W · W · W',
  },
  {
    id: 'komodo-dragon',
    name: 'Komodo Dragon 3.3',
    title: 'GM',
    rating: 3480,
    pieceLogo: 'n',
    country: 'ENG',
    botDepth: 3,
    engineStyle: 'endgame_master',
    category: 'best_engines',
    style: 'Positional squeeze & deep endgame technique',
    badgeLabel: 'GM Engine',
    online: true,
    recentForm: 'W · W · D · W · W',
  },
  {
    id: 'stockfish-16',
    name: 'Stockfish 16 Classic',
    title: 'GM',
    rating: 3340,
    pieceLogo: 'p',
    country: 'ENG',
    botDepth: 3,
    engineStyle: 'nnue_balanced',
    category: 'best_engines',
    style: 'Classical brute-force alpha-beta & sharp calculation',
    badgeLabel: 'GM Engine',
    online: true,
    recentForm: 'W · D · W · W · D',
  },

  // Best Beta Engines (GM-strength)
  {
    id: 'lc0-beta',
    name: 'Leela Chess Zero Beta',
    title: 'GM',
    rating: 3560,
    pieceLogo: 'b',
    country: 'NN',
    botDepth: 3,
    engineStyle: 'neural_positional',
    category: 'beta_engines',
    style: 'Neural beta · Deep strategic prophylaxis & bishop pairs',
    badgeLabel: 'Neural GM Beta',
    online: true,
    recentForm: 'W · W · D · W · W',
  },
  {
    id: 'torch-beta',
    name: 'Torch 3 Beta',
    title: 'GM',
    rating: 3520,
    pieceLogo: 'n',
    country: 'ENG',
    botDepth: 3,
    engineStyle: 'tactical_attack',
    category: 'beta_engines',
    style: 'Torch beta · Dynamic king-side sacrifices',
    badgeLabel: 'GM Beta',
    online: true,
    recentForm: 'W · W · W · D · W',
  },
  {
    id: 'berserk-beta',
    name: 'Berserk 13 Beta',
    title: 'GM',
    rating: 3410,
    pieceLogo: 'p',
    country: 'ENG',
    botDepth: 3,
    engineStyle: 'aggressive_initiative',
    category: 'beta_engines',
    style: 'Experimental aggressive initiative & fast counterplay',
    badgeLabel: 'GM Beta',
    online: true,
    recentForm: 'W · D · W · L · W',
  },

  // Named Grandmaster Roster (#4–#7)
  {
    id: 'gm-nisan-akyol',
    name: 'Nisan Akyol',
    title: 'GM',
    rating: 2820,
    isGmRoster: true,
    gmRank: 4,
    pieceLogo: 'b',
    country: 'TR',
    botDepth: 3,
    engineStyle: 'tactical_attack',
    category: 'titled_masters',
    style: '#4 Grandmaster · Fearless tactical sacrifices & sharp Sicilian counterplay',
    badgeLabel: 'Grandmaster',
    online: true,
    recentForm: 'W · W · D · W · W',
  },
  {
    id: 'gm-esref-tek',
    name: 'Esref Tek',
    title: 'GM',
    rating: 2785,
    isGmRoster: true,
    gmRank: 5,
    pieceLogo: 'n',
    country: 'TR',
    botDepth: 3,
    engineStyle: 'aggressive_initiative',
    category: 'titled_masters',
    style: '#5 Grandmaster · Dynamic king-side attacks & relentless initiative',
    badgeLabel: 'Grandmaster',
    online: true,
    recentForm: 'W · D · W · W · D',
  },
  {
    id: 'gm-lionel-messi',
    name: 'Lionel Messi',
    title: 'GM',
    rating: 2745,
    isGmRoster: true,
    gmRank: 6,
    pieceLogo: 'b',
    country: 'AR',
    botDepth: 3,
    engineStyle: 'neural_positional',
    category: 'titled_masters',
    style: '#6 Grandmaster · Effortless positional vision & surgical combinations',
    badgeLabel: 'Grandmaster',
    online: true,
    recentForm: 'W · W · D · W · L',
  },
  {
    id: 'gm-cristiano-ronaldo',
    name: 'Cristiano Ronaldo',
    title: 'GM',
    rating: 2720,
    isGmRoster: true,
    gmRank: 7,
    pieceLogo: 'n',
    country: 'PT',
    botDepth: 3,
    engineStyle: 'endgame_master',
    category: 'titled_masters',
    style: '#7 Grandmaster · Clutch endgame conversion & relentless winning mentality',
    badgeLabel: 'Grandmaster',
    online: true,
    recentForm: 'W · D · W · D · W',
  },

  // Club Players (1200 - 2000)
  {
    id: 'sofia',
    name: 'Sofia Reyes',
    rating: 1940,
    pieceLogo: 'b',
    country: 'ES',
    botDepth: 2,
    engineStyle: 'tactical_attack',
    category: 'club_players',
    style: 'Sharp tactical · Sicilian Najdorf attacker',
    badgeLabel: 'Club',
    online: true,
    recentForm: 'W · W · W · D · W',
  },
  {
    id: 'viktor',
    name: 'Viktor Lindqvist',
    rating: 1620,
    pieceLogo: 'n',
    country: 'SE',
    botDepth: 2,
    engineStyle: 'human_calibrated',
    category: 'club_players',
    style: 'Intermediate club · Berlin & Ruy Lopez',
    badgeLabel: 'Club',
    online: true,
    recentForm: 'D · W · L · W · D',
  },
  {
    id: 'amara',
    name: 'Amara Okafor',
    rating: 1320,
    pieceLogo: 'p',
    country: 'NG',
    botDepth: 1,
    engineStyle: 'human_calibrated',
    category: 'club_players',
    style: 'Rising competitor · Fast blitz intuition',
    badgeLabel: 'Club',
    online: true,
    recentForm: 'W · L · W · L · W',
  },

  // Beginners & Unrated Casual (400 - 1050 + Unrated)
  {
    id: 'liam-casual',
    name: 'Liam Thorne',
    rating: 980,
    pieceLogo: 'p',
    country: 'GB',
    botDepth: 1,
    engineStyle: 'human_calibrated',
    category: 'beginners_unrated',
    style: 'Developing amateur · Italian Game & simple tactics',
    badgeLabel: 'Beginner',
    online: true,
    recentForm: 'L · W · L · D · W',
  },
  {
    id: 'nora-starter',
    name: 'Nora Lind',
    rating: 620,
    pieceLogo: 'p',
    country: 'NO',
    botDepth: 1,
    engineStyle: 'human_calibrated',
    category: 'beginners_unrated',
    style: 'Casual learner · Friendly relaxed pace',
    badgeLabel: 'Novice',
    online: true,
    recentForm: 'L · L · W · L · D',
  },
  {
    id: 'practice-sparring',
    name: 'Club Sparring Bot',
    rating: 1500,
    isUnratedDefault: true,
    pieceLogo: 'n',
    country: 'GS',
    botDepth: 2,
    engineStyle: 'human_calibrated',
    category: 'beginners_unrated',
    style: 'Unrated friendly sparring partner · No rating stakes',
    badgeLabel: 'Unrated',
    online: true,
    recentForm: 'Unrated',
  },
];

export const QGD_PRE_18_FEN = 'r2q1rk1/pp2bppp/2n1pn2/3p2B1/2PP4/2N2P2/PP1N2PP/2RQ1RK1 w - - 0 18';

export const QGD_INITIAL_MOVES = [
  'Bxf6',
  'Bxf6',
  'Nde4',
  'Be7',
  'Qc2',
  'Qb6',
  'Rfd1',
  'Rfd8',
  'a3',
  'a5',
  'c5',
  'Qc7',
];

export interface TimeControl {
  id: string;
  label: string;
  category: string;
  initialMs: number;
  incrementMs: number;
  description: string;
}

export const TIME_CONTROLS: TimeControl[] = [
  {
    id: '1|0',
    label: '1|0 Bullet',
    category: 'Bullet',
    initialMs: 60_000,
    incrementMs: 0,
    description: '1 min + 0 sec',
  },
  {
    id: '3|2',
    label: '3|2 Blitz',
    category: 'Blitz',
    initialMs: 180_000,
    incrementMs: 2_000,
    description: '3 min + 2 sec',
  },
  {
    id: '5|0',
    label: '5|0 Blitz',
    category: 'Blitz',
    initialMs: 300_000,
    incrementMs: 0,
    description: '5 min + 0 sec',
  },
  {
    id: '10|0',
    label: '10|0 Rapid',
    category: 'Rapid',
    initialMs: 600_000,
    incrementMs: 0,
    description: '10 min + 0 sec',
  },
];

export type PuzzleTheme = 'Pins' | 'Forks' | 'Skewers' | 'Back Rank' | 'Mate Patterns';

export interface ChessPuzzle {
  id: string;
  title: string;
  rating: number;
  theme: PuzzleTheme;
  fen: string;
  solutionSan: string[];
  hintText: string;
}

export const CHESS_PUZZLES: ChessPuzzle[] = [
  {
    id: 'p1',
    title: 'Back-Rank Decoy',
    rating: 1680,
    theme: 'Back Rank',
    fen: '3r2k1/5ppp/8/8/8/8/5PPP/3QR1K1 w - - 0 1',
    solutionSan: ['Qxd8#'],
    hintText: 'Look at the undefended d8 rook on the back rank.',
  },
  {
    id: 'p2',
    title: 'King & Queen Knight Fork',
    rating: 1745,
    theme: 'Forks',
    fen: '4k3/8/3q4/8/4N3/8/8/4K3 w - - 0 1',
    solutionSan: ['Nxd6+'],
    hintText: 'Check the Black king while attacking the queen at the same time.',
  },
  {
    id: 'p3',
    title: 'Royal Family Knight Fork',
    rating: 1790,
    theme: 'Forks',
    fen: '4k3/8/8/7q/4N3/8/8/4K3 w - - 0 1',
    solutionSan: ['Nf6+', 'Ke7', 'Nxh5'],
    hintText: 'Leap your knight to f6 to check the king and attack the queen on h5.',
  },
  {
    id: 'p4',
    title: 'Diagonal Absolute Pin',
    rating: 1720,
    theme: 'Pins',
    fen: '6k1/6pp/4q3/8/8/1P6/6PP/5BK1 w - - 0 1',
    solutionSan: ['Bc4'],
    hintText: 'Pin the Black queen to the g8 king along the a2-g8 diagonal.',
  },
  {
    id: 'p5',
    title: 'Exploiting the E-File Pin',
    rating: 1810,
    theme: 'Pins',
    fen: '4k3/8/4n3/8/3P4/8/4R3/4K3 w - - 0 1',
    solutionSan: ['d5', 'Kd7', 'dxe6+'],
    hintText: 'The e6 knight is pinned to the e8 king—attack it with a pawn.',
  },
  {
    id: 'p6',
    title: 'Seventh-Rank Rook Skewer',
    rating: 1760,
    theme: 'Skewers',
    fen: '8/4k2q/8/8/8/8/8/R5K1 w - - 0 1',
    solutionSan: ['Ra7+', 'Kf6', 'Rxh7'],
    hintText: 'Drive the Black king off the 7th rank to win the queen behind it.',
  },
  {
    id: 'p7',
    title: 'Long-Diagonal Bishop Skewer',
    rating: 1840,
    theme: 'Skewers',
    fen: '7q/8/5k2/8/1B6/8/8/6K1 w - - 0 1',
    solutionSan: ['Bc3+', 'Kf5', 'Bxh8'],
    hintText: 'Check the f6 king along the a1-h8 diagonal to skewer the h8 queen.',
  },
  {
    id: 'p8',
    title: 'Classic Smothered Finish',
    rating: 1890,
    theme: 'Mate Patterns',
    fen: '6rk/6pp/7N/8/8/8/6PP/6K1 w - - 0 1',
    solutionSan: ['Nf7#'],
    hintText: 'The Black king has zero flight squares on h8.',
  },
  {
    id: 'p9',
    title: 'Queen Sacrifice Deflection',
    rating: 1960,
    theme: 'Back Rank',
    fen: '2r3k1/5ppp/8/8/8/5Q2/5PPP/4R1K1 w - - 0 1',
    solutionSan: ['Re8+', 'Rxe8', 'Qxf7+', 'Kh8', 'Qxe8#'],
    hintText: 'Force the c8 rook off the back rank first.',
  },
  {
    id: 'p10',
    title: 'Arabian Mate Pattern',
    rating: 1820,
    theme: 'Mate Patterns',
    fen: '7k/5R2/5N2/8/8/8/8/6K1 w - - 0 1',
    solutionSan: ['Rh7#'],
    hintText: 'Your knight covers g8 and h7; bring the rook in.',
  },
  {
    id: 'p11',
    title: 'Eighth-Rank Rook Strike',
    rating: 1180,
    theme: 'Back Rank',
    fen: '6k1/5ppp/8/8/8/8/5PPP/3R2K1 w - - 0 1',
    solutionSan: ['Rd8#'],
    hintText: 'Black’s pawns block the king from escaping up the board.',
  },
  {
    id: 'p12',
    title: 'Supported Queen Checkmate',
    rating: 1240,
    theme: 'Mate Patterns',
    fen: '3qk3/8/4K3/8/8/8/5Q2/8 w - - 0 1',
    solutionSan: ['Qf7#'],
    hintText: 'Step the queen directly in front of the Black king under your king’s protection.',
  },
  {
    id: 'p13',
    title: 'E-File Queen Pin Trap',
    rating: 1410,
    theme: 'Pins',
    fen: '4k3/8/4q3/8/8/8/2R5/5BK1 w - - 0 1',
    solutionSan: ['Re2'],
    hintText: 'Slide your rook to e2 under the f1 bishop’s protection to pin the queen.',
  },
  {
    id: 'p14',
    title: 'Royal Rook Fork on d6',
    rating: 1320,
    theme: 'Forks',
    fen: '2r1k3/8/8/8/4N3/8/8/6K1 w - - 0 1',
    solutionSan: ['Nd6+'],
    hintText: 'Check the e8 king and attack the c8 rook in one knight leap.',
  },
  {
    id: 'p15',
    title: 'Back-Rank Queen & Rook Battery',
    rating: 1480,
    theme: 'Back Rank',
    fen: '2rr2k1/5ppp/8/8/8/3Q4/5PPP/3R2K1 w - - 0 1',
    solutionSan: ['Qxd8+', 'Rxd8', 'Rxd8#'],
    hintText: 'Sacrifice the queen on d8 first; your d1 rook finishes the back-rank mate.',
  },
  {
    id: 'p16',
    title: 'Pawn-Supported Queen Mate',
    rating: 1560,
    theme: 'Mate Patterns',
    fen: '5rk1/6pp/6P1/8/8/7Q/8/6K1 w - - 0 1',
    solutionSan: ['Qxh7#'],
    hintText: 'Your advanced g6 pawn seals the f7 and h7 squares.',
  },
  {
    id: 'p17',
    title: 'Diagonal Pin on the Rook',
    rating: 1640,
    theme: 'Pins',
    fen: '6k1/6pp/4r3/8/8/1P6/6PP/5BK1 w - - 0 1',
    solutionSan: ['Bc4'],
    hintText: 'Pin the e6 rook directly to the g8 king along the a2-g8 diagonal.',
  },
  {
    id: 'p18',
    title: 'Exploiting the E-File Pin',
    rating: 1940,
    theme: 'Pins',
    fen: '4k3/4n3/8/3P4/8/8/4R3/6K1 w - - 0 1',
    solutionSan: ['d6'],
    hintText: 'Attack the pinned e7 knight with a pawn—it cannot move off the e-file.',
  },
  {
    id: 'p19',
    title: 'Forced Eighth-Rank Rook Skewer',
    rating: 2020,
    theme: 'Skewers',
    fen: '3k3r/2p1p3/8/8/8/8/8/R5K1 w - - 0 1',
    solutionSan: ['Ra8+', 'Kd7', 'Rxh8'],
    hintText: 'Drive the d8 king off the eighth rank to win the h8 rook behind it.',
  },
  {
    id: 'p20',
    title: 'Royal Triple-Fork on d6',
    rating: 2110,
    theme: 'Forks',
    fen: '4k3/8/8/1r3q2/2N5/8/8/6K1 w - - 0 1',
    solutionSan: ['Nd6+'],
    hintText: 'One knight leap checks the king while attacking both the rook and the queen.',
  },
  {
    id: 'p21',
    title: 'Knight Recapture Deflection Mate',
    rating: 2190,
    theme: 'Back Rank',
    fen: '2r3k1/4nppp/8/8/2Q5/8/5PPP/3R2K1 w - - 0 1',
    solutionSan: ['Qxc8+', 'Nxc8', 'Rd8#'],
    hintText: 'Force the e7 knight off its guard duty by sacrificing the queen on c8.',
  },
  {
    id: 'p22',
    title: "Lolli's Mate Breakthrough",
    rating: 2260,
    theme: 'Mate Patterns',
    fen: '5rk1/5p1p/5PpQ/8/8/8/8/6K1 w - - 0 1',
    solutionSan: ['Qg7#'],
    hintText: 'With the f6 pawn cramping Black’s king, step the queen straight to g7.',
  },
  {
    id: 'p23',
    title: 'Bishop-Backed Rook Skewer',
    rating: 2320,
    theme: 'Skewers',
    fen: '8/2k4q/8/8/8/5B2/8/1R4K1 w - - 0 1',
    solutionSan: ['Rb7+'],
    hintText: 'Check on b7 under your f3 bishop’s protection to skewer the h7 queen.',
  },
  {
    id: 'p24',
    title: "Philidor's Legacy Smothered Mate",
    rating: 2390,
    theme: 'Mate Patterns',
    fen: '3r3k/6pp/8/4N3/2Q5/8/8/5RK1 w - - 0 1',
    solutionSan: ['Nf7+', 'Kg8', 'Nh6+', 'Kh8', 'Qg8+', 'Rxg8', 'Nf7#'],
    hintText: 'Start with Nf7+, force double check with Nh6+, then sacrifice the queen on g8.',
  },
  {
    id: 'p25',
    title: 'Back-Rank Decoy Over Capture',
    rating: 2450,
    theme: 'Back Rank',
    fen: '3r2k1/5ppp/4q3/8/8/1B6/5PPP/3RQ1K1 w - - 0 1',
    solutionSan: ['Rxd8+', 'Qe8', 'Rxe8#'],
    hintText: 'Ignore the e6 queen for a moment—strike the back rank first!',
  },
];

export const GM_ROSTER: PlayerProfile[] = OPPONENTS.filter((o) => o.isGmRoster).sort(
  (a, b) => (a.gmRank ?? 99) - (b.gmRank ?? 99)
);

export function isAll3gnaBot(nameOrId?: string): boolean {
  if (!nameOrId) return false;
  const normalized = nameOrId.toLowerCase().replace(/\s+/g, '');
  return normalized.includes('all3gna');
}

export const DAILY_PUZZLES: ChessPuzzle[] = [
  {
    id: 'daily-1',
    title: "Anastasia's Mate",
    rating: 1950,
    theme: 'Mate Patterns',
    fen: '7k/4N1pp/8/8/3R4/3Q4/6PP/6K1 w - - 0 1',
    solutionSan: ['Qxh7+', 'Kxh7', 'Rh4#'],
    hintText: 'Sacrifice the queen on h7 to draw the king onto the open h-file.',
  },
  {
    id: 'daily-2',
    title: "Boden's Criss-Cross Mate",
    rating: 1910,
    theme: 'Mate Patterns',
    fen: '1rkr4/pp1n4/2n5/8/8/2QB4/PPP5/2K5 w - - 0 1',
    solutionSan: ['Qxc6+', 'bxc6', 'Ba6#'],
    hintText: 'Open the a6-f1 diagonal by sacrificing the queen on c6.',
  },
  {
    id: 'daily-3',
    title: 'Opera Mate Pattern',
    rating: 1840,
    theme: 'Back Rank',
    fen: '3rkb1r/p3pppp/8/B7/8/8/PPP5/2KR4 w - - 0 1',
    solutionSan: ['Rxd8#'],
    hintText: 'The a5 bishop supports the d8 square and cuts off the c7 escape.',
  },
  {
    id: 'daily-4',
    title: 'Bishop & Rook Back-Rank Mate',
    rating: 1780,
    theme: 'Back Rank',
    fen: '6k1/5p1p/4p1p1/8/8/2B5/5PPP/3R2K1 w - - 0 1',
    solutionSan: ['Rd8#'],
    hintText: 'Your c3 bishop seals off g7 and h8 on the long diagonal.',
  },
  {
    id: 'daily-5',
    title: 'Queen Skewer on the Eighth',
    rating: 1865,
    theme: 'Skewers',
    fen: '4k2r/8/8/8/8/8/Q7/6K1 w - - 0 1',
    solutionSan: ['Qa8+', 'Ke7', 'Qxh8'],
    hintText: 'Check the Black king on the 8th rank to win the h8 rook behind it.',
  },
  {
    id: 'daily-6',
    title: 'Knight Royal Check & Rook Fork',
    rating: 1830,
    theme: 'Forks',
    fen: '4k3/8/4r3/3N4/8/8/8/6K1 w - - 0 1',
    solutionSan: ['Nc7+', 'Kf7', 'Nxe6'],
    hintText: 'Jump to c7 to fork the e8 king and the e6 rook simultaneously.',
  },
  {
    id: 'daily-7',
    title: 'Diagonal Bishop Skewer',
    rating: 1895,
    theme: 'Skewers',
    fen: '3q4/4k3/8/8/8/4B3/8/6K1 w - - 0 1',
    solutionSan: ['Bg5+', 'Kd7', 'Bxd8'],
    hintText: 'Check the e7 king along the c1-h6 diagonal to skewer the d8 queen.',
  },
];

export interface OpeningLesson {
  id: string;
  eco: string;
  name: string;
  level: string;
  summary: string;
  moves: Array<{ san: string; note: string }>;
}

export const OPENING_LESSONS: OpeningLesson[] = [
  {
    id: 'qgd',
    eco: 'D37',
    name: "Queen's Gambit Declined",
    level: 'Intermediate',
    summary: 'Classical central tension where Black defends d5 solidly with e6 and develops harmoniously.',
    moves: [
      { san: 'd4', note: 'White claims the center and opens lines for the dark-squared bishop.' },
      { san: 'd5', note: 'Black establishes an equal central foothold on d5.' },
      { san: 'c4', note: 'The Queen’s Gambit challenges Black’s d5 pawn from the flank.' },
      { san: 'e6', note: 'Orthodox Defense: Black supports d5 with a pawn and opens the f8-bishop.' },
      { san: 'Nc3', note: 'Increases pressure against d5 and controls e4.' },
      { san: 'Nf6', note: 'Develops toward the center and reinforces d5.' },
      { san: 'Bg5', note: 'Pins the f6 knight to the queen, sharpening central pressure.' },
      { san: 'Be7', note: 'Breaks the pin cleanly and prepares kingside castling.' },
    ],
  },
  {
    id: 'italian',
    eco: 'C50',
    name: 'Italian Game · Giuoco Piano',
    level: 'Foundational',
    summary: 'Rapid minor-piece development targeting the vulnerable f7 square.',
    moves: [
      { san: 'e4', note: 'Controls d5 and f5 while freeing the queen and light-squared bishop.' },
      { san: 'e5', note: 'Mirrors central space and fights for d4.' },
      { san: 'Nf3', note: 'Develops with tempo by attacking Black’s e5 pawn.' },
      { san: 'Nc6', note: 'Defends e5 naturally and contests d4.' },
      { san: 'Bc4', note: 'Targets f7 along the a2-g8 diagonal.' },
      { san: 'Bc5', note: 'Mirrors White’s bishop activity and eyes f2.' },
    ],
  },
  {
    id: 'sicilian',
    eco: 'B90',
    name: 'Sicilian Defense · Najdorf',
    level: 'Advanced',
    summary: 'Asymmetrical counterattacking system creating rich imbalances from move one.',
    moves: [
      { san: 'e4', note: 'White stakes out central space.' },
      { san: 'c5', note: 'Black fights asymmetrically for d4 without mirroring e5.' },
      { san: 'Nf3', note: 'Prepares the d4 central break.' },
      { san: 'd6', note: 'Covers e5 and gives the c8-bishop scope.' },
      { san: 'd4', note: 'Opens the center immediately.' },
      { san: 'cxd4', note: 'Trades a wing pawn for White’s central d-pawn.' },
      { san: 'Nxd4', note: 'Centralizes the knight.' },
      { san: 'Nf6', note: 'Attacks e4 immediately.' },
      { san: 'Nc3', note: 'Defends e4 and develops.' },
      { san: 'a6', note: 'The Najdorf signature: prevents Bb5+ and prepares ...b5.' },
    ],
  },
];

export interface MasterBroadcast {
  id: string;
  event: string;
  round: string;
  white: { name: string; rating: number; country: string };
  black: { name: string; rating: number; country: string };
  opening: string;
  result: string;
  moves: string[];
}

export const MASTER_BROADCASTS: MasterBroadcast[] = [
  {
    id: 'opera-1858',
    event: 'Paris Opera Exhibition',
    round: 'Featured Classic',
    white: { name: 'Paul Morphy', rating: 2690, country: 'US' },
    black: { name: 'Duke of Brunswick', rating: 2210, country: 'DE' },
    opening: 'Philidor Defense · C41',
    result: '1-0',
    moves: [
      'e4', 'e5', 'Nf3', 'd6', 'd4', 'Bg4', 'dxe5', 'Bxf3', 'Qxf3', 'dxe5',
      'Bc4', 'Nf6', 'Qb3', 'Qe7', 'Nc3', 'c6', 'Bg5', 'b5', 'Nxb5', 'cxb5',
      'Bxb5+', 'Nbd7', 'O-O-O', 'Rd8', 'Rxd7', 'Rxd7', 'Rd1', 'Qe6', 'Bxd7+', 'Nxd7',
      'Qb8+', 'Nxb8', 'Rd8#',
    ],
  },
  {
    id: 'immortal-1851',
    event: 'London Grand Tournament',
    round: 'Round 4',
    white: { name: 'Adolf Anderssen', rating: 2640, country: 'DE' },
    black: { name: 'Lionel Kieseritzky', rating: 2560, country: 'FR' },
    opening: "King's Gambit · C33",
    result: '1-0',
    moves: [
      'e4', 'e5', 'f4', 'exf4', 'Bc4', 'Qh4+', 'Kf1', 'b5', 'Bxb5', 'Nf6',
      'Nf3', 'Qh6', 'd3', 'Nh5', 'Nh4', 'Qg5', 'Nf5', 'c6', 'g4', 'Nf6',
      'Rg1', 'cxb5', 'h4', 'Qg6', 'h5', 'Qg5', 'Qf3', 'Ng8', 'Bxf4', 'Qf6',
      'Nc3', 'Bc5', 'Nd5', 'Qxb2', 'Bd6', 'Bxg1', 'e5', 'Qxa1+', 'Ke2', 'Na6',
      'Nxg7+', 'Kd8', 'Qf6+', 'Nxf6', 'Be7#',
    ],
  },
];

export interface EloHistoryPoint {
  id: string;
  date: string;
  daysAgo: number;
  rating: number;
  delta: number;
  opponent: string;
  result: 'Win' | 'Draw' | 'Loss';
  timeControl: string;
}

export const INITIAL_ELO_HISTORY: EloHistoryPoint[] = [
  { id: 'h1', date: 'Sep 05', daysAgo: 83, rating: 1748, delta: 0, opponent: 'Viktor Lindqvist', result: 'Draw', timeControl: '3|2 Blitz' },
  { id: 'h2', date: 'Sep 11', daysAgo: 77, rating: 1762, delta: 14, opponent: 'Amara Okafor', result: 'Win', timeControl: '3|2 Blitz' },
  { id: 'h3', date: 'Sep 18', daysAgo: 70, rating: 1754, delta: -8, opponent: 'Marcus Chen', result: 'Loss', timeControl: '3|2 Blitz' },
  { id: 'h4', date: 'Sep 26', daysAgo: 62, rating: 1769, delta: 15, opponent: 'Liam Thorne', result: 'Win', timeControl: '5|0 Blitz' },
  { id: 'h5', date: 'Oct 03', daysAgo: 55, rating: 1781, delta: 12, opponent: 'Viktor Lindqvist', result: 'Win', timeControl: '3|2 Blitz' },
  { id: 'h6', date: 'Oct 12', daysAgo: 46, rating: 1773, delta: -8, opponent: 'Petra Novak', result: 'Loss', timeControl: '3|2 Blitz' },
  { id: 'h7', date: 'Oct 21', daysAgo: 37, rating: 1790, delta: 17, opponent: 'Sofia Reyes', result: 'Win', timeControl: '3|2 Blitz' },
  { id: 'h8', date: 'Nov 01', daysAgo: 26, rating: 1802, delta: 12, opponent: 'Marcus Chen', result: 'Win', timeControl: '3|2 Blitz' },
  { id: 'h9', date: 'Nov 06', daysAgo: 21, rating: 1802, delta: 0, opponent: 'Petra Novak', result: 'Draw', timeControl: '5|0 Blitz' },
  { id: 'h10', date: 'Nov 11', daysAgo: 16, rating: 1815, delta: 13, opponent: 'Mateo Alvarez', result: 'Win', timeControl: '3|2 Blitz' },
  { id: 'h11', date: 'Nov 16', daysAgo: 11, rating: 1807, delta: -8, opponent: 'Sofia Reyes', result: 'Loss', timeControl: '3|2 Blitz' },
  { id: 'h12', date: 'Nov 20', daysAgo: 7, rating: 1821, delta: 14, opponent: 'Marcus Chen', result: 'Win', timeControl: '3|2 Blitz' },
  { id: 'h13', date: 'Nov 23', daysAgo: 4, rating: 1834, delta: 13, opponent: 'Club Swiss Rd 4', result: 'Win', timeControl: '3|2 Blitz' },
  { id: 'h14', date: 'Nov 25', daysAgo: 2, rating: 1828, delta: -6, opponent: 'Kenji Kuroda', result: 'Loss', timeControl: '3|2 Blitz' },
  { id: 'h15', date: 'Nov 27', daysAgo: 0, rating: 1842, delta: 14, opponent: 'Sofia Reyes', result: 'Win', timeControl: '3|2 Blitz' },
];

