import { Chess, PieceSymbol, Square } from 'chess.js';
import { ChessPuzzle, MASTER_BROADCASTS, PuzzleTheme } from './matchData';

export interface WatchableGame {
  id: string;
  event: string;
  round: string;
  white: { name: string; rating: number; title?: string; country: string };
  black: { name: string; rating: number; title?: string; country: string };
  opening: string;
  result: string;
  moves: string[];
  source: 'Lichess TV' | 'Lichess Tournament' | 'Chess.com Live' | 'Master Classic';
  lichessUrl?: string;
  externalUrl?: string;
  speed?: string;
}

export interface LichessTournamentItem {
  id: string;
  name: string;
  status: 'started' | 'created' | 'finished';
  nbPlayers: number;
  minutes: number;
  clockLabel: string;
  perfName: string;
  winnerName?: string;
  startsAt?: number;
  url: string;
}

export interface ChessComStreamer {
  username: string;
  isLive: boolean;
  platform: string;
  streamUrl: string;
  profileUrl: string;
}

export const FALLBACK_LICHESS_GAMES: WatchableGame[] = [
  {
    id: 'lichess-carlsen-firouzja',
    event: 'Lichess Titled Arena · Featured',
    round: 'Round 12',
    white: { name: 'DrNykterstein (Carlsen)', rating: 3180, title: 'GM', country: 'NO' },
    black: { name: 'alireza2003 (Firouzja)', rating: 3145, title: 'GM', country: 'FR' },
    opening: 'Ruy Lopez · Berlin Defense (C65)',
    result: '1-0',
    source: 'Lichess TV',
    speed: 'Blitz 3+0',
    lichessUrl: 'https://lichess.org/tv',
    moves: [
      'e4', 'e5', 'Nf3', 'Nc6', 'Bb5', 'Nf6', 'd3', 'Bc5', 'c3', 'O-O',
      'O-O', 'Re8', 'Re1', 'a6', 'Ba4', 'b5', 'Bc2', 'd6', 'Nbd2', 'h6',
      'Nf1', 'Bb6', 'Ng3', 'd5', 'exd5', 'Nxd5', 'h3', 'Bb7', 'a4', 'Qd7',
      'axb5', 'axb5', 'Rxa8', 'Bxa8', 'Bb3', 'Na5', 'Ba2', 'c5', 'Nxe5', 'Qb7',
    ],
  },
  {
    id: 'lichess-nakamura-so',
    event: 'Lichess Grandmaster Blitz',
    round: 'Featured Board 1',
    white: { name: 'Hikaru Nakamura', rating: 3165, title: 'GM', country: 'US' },
    black: { name: 'Wesley So', rating: 3095, title: 'GM', country: 'US' },
    opening: 'Queen’s Gambit Declined (D37)',
    result: '1-0',
    source: 'Lichess TV',
    speed: 'Blitz 3+2',
    lichessUrl: 'https://lichess.org/tv',
    moves: [
      'd4', 'Nf6', 'c4', 'e6', 'Nf3', 'd5', 'Nc3', 'Be7', 'Bf4', 'O-O',
      'e3', 'c5', 'dxc5', 'Bxc5', 'Qc2', 'Nc6', 'a3', 'Qa5', 'O-O-O', 'Be7',
      'h4', 'Rd8', 'Ng5', 'h6', 'cxd5', 'exd5', 'Bc4', 'Be6', 'Nxe6', 'fxe6',
    ],
  },
  ...MASTER_BROADCASTS.map((b) => ({
    id: b.id,
    event: b.event,
    round: b.round,
    white: { ...b.white, title: 'GM' },
    black: { ...b.black, title: 'GM' },
    opening: b.opening,
    result: b.result,
    moves: b.moves,
    source: 'Master Classic' as const,
    speed: 'Classical',
  })),
];

export const FALLBACK_CHESSCOM_STREAMERS: ChessComStreamer[] = [
  {
    username: 'GMHikaru',
    isLive: true,
    platform: 'Chess.com TV',
    streamUrl: 'https://www.chess.com/tv',
    profileUrl: 'https://www.chess.com/member/hikaru',
  },
  {
    username: 'DanielNaroditsky',
    isLive: true,
    platform: 'Twitch',
    streamUrl: 'https://www.chess.com/tv',
    profileUrl: 'https://www.chess.com/member/danielnaroditsky',
  },
  {
    username: 'GothamChess',
    isLive: true,
    platform: 'YouTube',
    streamUrl: 'https://www.chess.com/tv',
    profileUrl: 'https://www.chess.com/member/gothamchess',
  },
  {
    username: 'ChessBrah',
    isLive: true,
    platform: 'Twitch',
    streamUrl: 'https://www.chess.com/tv',
    profileUrl: 'https://www.chess.com/member/aman',
  },
];

export const FALLBACK_CHESSCOM_GAMES: WatchableGame[] = [
  {
    id: 'chesscom-titled-tuesday-1',
    event: 'Chess.com Titled Tuesday · Live Featured',
    round: 'Round 11',
    white: { name: 'Hikaru', rating: 3294, title: 'GM', country: 'US' },
    black: { name: 'DanielNaroditsky', rating: 3182, title: 'GM', country: 'US' },
    opening: 'Sicilian Defense · Closed Variation (B23)',
    result: '1-0',
    source: 'Chess.com Live',
    speed: 'Blitz 3+1',
    externalUrl: 'https://www.chess.com/tv',
    moves: [
      'e4', 'c5', 'Nc3', 'Nc6', 'Bb5', 'g6', 'Bxc6', 'dxc6', 'd3', 'Bg7',
      'f4', 'Nf6', 'Nf3', 'O-O', 'O-O', 'b6', 'Qe1', 'Ba6', 'Qh4', 'c4',
      'd4', 'e6', 'Qe1', 'c5', 'dxc5', 'bxc5', 'e5', 'Nd5', 'Ne4', 'Qc7',
    ],
  },
  {
    id: 'chesscom-speed-chess-2',
    event: 'Chess.com Speed Chess Championship',
    round: 'Semifinal',
    white: { name: 'MagnusCarlsen', rating: 3320, title: 'GM', country: 'NO' },
    black: { name: 'Firouzja2003', rating: 3255, title: 'GM', country: 'FR' },
    opening: 'Catalan Opening · Open Defense (E04)',
    result: '1-0',
    source: 'Chess.com Live',
    speed: 'Blitz 5+1',
    externalUrl: 'https://www.chess.com/tv',
    moves: [
      'd4', 'Nf6', 'c4', 'e6', 'g3', 'd5', 'Bg2', 'dxc4', 'Nf3', 'a6',
      'O-O', 'Nc6', 'e3', 'Rb8', 'Qe2', 'b5', 'b3', 'cxb3', 'axb3', 'Bb7',
      'Rd1', 'Be7', 'Ne5', 'Nxe5', 'dxe5', 'Nd5', 'e4', 'Nb4', 'Rxd8+', 'Rxd8',
    ],
  },
];

export const FALLBACK_TOURNAMENTS: LichessTournamentItem[] = [
  {
    id: 'titled-arena-live',
    name: 'Lichess Titled Arena (Curated Fallback)',
    status: 'started',
    nbPlayers: 412,
    minutes: 120,
    clockLabel: '3+0',
    perfName: 'Blitz',
    url: 'https://lichess.org/tournament',
  },
  {
    id: 'rapid-shield-arena',
    name: 'Weekly Rapid Shield Arena',
    status: 'started',
    nbPlayers: 685,
    minutes: 90,
    clockLabel: '10+0',
    perfName: 'Rapid',
    url: 'https://lichess.org/tournament',
  },
];

export function parseNdjsonLines<T>(rawText: string): T[] {
  const results: T[] = [];
  for (const line of rawText.split('\n')) {
    const trimmed = line.trim();
    if (!trimmed) continue;
    try {
      results.push(JSON.parse(trimmed) as T);
    } catch {
      // skip malformed NDJSON line
    }
  }
  return results;
}

function mapLichessTheme(themes: string[] = []): PuzzleTheme {
  const lower = themes.map((t) => t.toLowerCase());
  if (lower.some((t) => t.includes('pin'))) return 'Pins';
  if (lower.some((t) => t.includes('fork') || t.includes('double'))) return 'Forks';
  if (lower.some((t) => t.includes('skewer'))) return 'Skewers';
  if (lower.some((t) => t.includes('backrank'))) return 'Back Rank';
  return 'Mate Patterns';
}

export function parseLichessPuzzlePayload(payload: {
  game?: { pgn?: string };
  puzzle?: {
    id?: string;
    rating?: number;
    themes?: string[];
    initialPly?: number;
    solution?: string[];
  };
}): ChessPuzzle | null {
  const pgn = payload.game?.pgn;
  const solutionUci = payload.puzzle?.solution;
  if (!pgn || !Array.isArray(solutionUci) || solutionUci.length === 0) {
    return null;
  }

  try {
    const tokens = pgn
      .trim()
      .split(/\s+/)
      .filter((t) => t && !/^\d+\.+$/.test(t));

    const chess = new Chess();
    const initialPly =
      typeof payload.puzzle?.initialPly === 'number'
        ? Math.min(tokens.length, payload.puzzle.initialPly + 1)
        : tokens.length;

    for (let i = 0; i < initialPly; i++) {
      chess.move(tokens[i]);
    }

    const startFen = chess.fen();
    const solutionSan: string[] = [];

    for (const uci of solutionUci) {
      if (uci.length < 4) return null;
      const from = uci.slice(0, 2) as Square;
      const to = uci.slice(2, 4) as Square;
      const promotion = uci[4] ? (uci[4] as PieceSymbol) : undefined;
      const res = chess.move({ from, to, promotion });
      if (!res) return null;
      solutionSan.push(res.san);
    }

    const theme = mapLichessTheme(payload.puzzle?.themes);
    const id = payload.puzzle?.id ?? `lichess-${Date.now()}`;
    return {
      id: `lichess-${id}`,
      title: `Lichess Live Puzzle #${id}`,
      rating: payload.puzzle?.rating ?? 1850,
      theme,
      fen: startFen,
      solutionSan,
      hintText: `Live Lichess motif (${payload.puzzle?.themes?.slice(0, 3).join(', ') || theme}). Find the strongest move!`,
    };
  } catch {
    return null;
  }
}

export function computePuzzleRatingDelta(
  userRating: number,
  puzzleRating: number,
  solved: boolean
): number {
  const expected = 1 / (1 + Math.pow(10, (puzzleRating - userRating) / 400));
  const k = 28;
  const raw = Math.round(k * ((solved ? 1 : 0) - expected));
  if (solved) return Math.max(6, Math.min(26, raw));
  return Math.min(-6, Math.max(-24, raw));
}

async function fetchWithTimeout(url: string, init?: RequestInit, timeoutMs = 6000): Promise<Response> {
  const controller = new AbortController();
  const timer = globalThis.setTimeout(() => controller.abort(), timeoutMs);
  try {
    return await fetch(url, { ...init, signal: controller.signal });
  } finally {
    globalThis.clearTimeout(timer);
  }
}

interface LichessExportGame {
  id: string;
  speed?: string;
  status?: string;
  winner?: 'white' | 'black';
  moves?: string;
  opening?: { eco?: string; name?: string };
  players?: {
    white?: { user?: { name?: string; title?: string }; rating?: number };
    black?: { user?: { name?: string; title?: string }; rating?: number };
  };
}

function mapExportedGameToWatchable(
  raw: LichessExportGame,
  eventLabel: string,
  roundLabel: string,
  source: WatchableGame['source']
): WatchableGame | null {
  if (!raw.moves || !raw.id) return null;
  const moveTokens = raw.moves.trim().split(/\s+/).filter(Boolean);
  if (moveTokens.length < 4) return null;

  const wName = raw.players?.white?.user?.name ?? 'Anonymous';
  const bName = raw.players?.black?.user?.name ?? 'Anonymous';
  const wRating = raw.players?.white?.rating ?? 2200;
  const bRating = raw.players?.black?.rating ?? 2200;
  const wTitle = raw.players?.white?.user?.title;
  const bTitle = raw.players?.black?.user?.title;
  const result =
    raw.winner === 'white' ? '1-0' : raw.winner === 'black' ? '0-1' : '½-½';

  return {
    id: raw.id,
    event: eventLabel,
    round: roundLabel,
    white: { name: wName, rating: wRating, title: wTitle, country: 'INT' },
    black: { name: bName, rating: bRating, title: bTitle, country: 'INT' },
    opening: raw.opening?.name
      ? `${raw.opening.name}${raw.opening.eco ? ` (${raw.opening.eco})` : ''}`
      : 'Lichess Live Game',
    result,
    moves: moveTokens,
    source,
    speed: raw.speed ? raw.speed.toUpperCase() : 'LIVE',
    lichessUrl: `https://lichess.org/${raw.id}`,
  };
}

export async function fetchLichessTvGames(): Promise<{
  games: WatchableGame[];
  fromLiveApi: boolean;
}> {
  try {
    const res = await fetchWithTimeout('/api/streams/lichess/tv', {
      headers: { Accept: 'application/json' },
    });
    if (res.ok) {
      const json = (await res.json()) as {
        games?: Array<{ channelKey: string; game: LichessExportGame }>;
        fromLiveApi?: boolean;
      };
      const mapped = (json.games ?? [])
        .map((item) =>
          mapExportedGameToWatchable(
            item.game,
            `Lichess TV · ${item.channelKey.toUpperCase()}`,
            'Live Channel',
            'Lichess TV'
          )
        )
        .filter((g): g is WatchableGame => g !== null);
      if (mapped.length > 0) {
        return { games: mapped, fromLiveApi: Boolean(json.fromLiveApi) };
      }
    }
  } catch {
    // fallback below
  }
  return {
    games: FALLBACK_LICHESS_GAMES.filter((g) => g.source === 'Lichess TV'),
    fromLiveApi: false,
  };
}

export async function fetchChessComLiveStreams(): Promise<{
  streamers: ChessComStreamer[];
  games: WatchableGame[];
  fromLiveApi: boolean;
}> {
  try {
    const res = await fetchWithTimeout('/api/streams/chesscom', {
      headers: { Accept: 'application/json' },
    });
    if (res.ok) {
      const json = (await res.json()) as {
        streamers?: ChessComStreamer[];
        games?: Array<{
          id: string;
          gmUser: string;
          url: string;
          timeClass: string;
          timeControl: string;
          pgn: string;
        }>;
        fromLiveApi?: boolean;
      };

      const parsedGames: WatchableGame[] = [];
      for (const g of json.games ?? []) {
        if (!g.pgn) continue;
        try {
          const chess = new Chess();
          chess.loadPgn(g.pgn);
          const headers = chess.getHeaders();
          const moves = chess.history();
          if (moves.length >= 4) {
            parsedGames.push({
              id: g.id,
              event: `Chess.com · ${headers.Event || g.timeClass.toUpperCase()}`,
              round: headers.Round || 'Live Archive',
              white: {
                name: headers.White || g.gmUser,
                rating: Number(headers.WhiteElo) || 2950,
                title: 'GM',
                country: 'INT',
              },
              black: {
                name: headers.Black || 'GM Challenger',
                rating: Number(headers.BlackElo) || 2900,
                title: 'GM',
                country: 'INT',
              },
              opening: headers.ECOUrl
                ? headers.ECOUrl.split('/').pop()?.replace(/-/g, ' ') || 'Chess.com Master Line'
                : `ECO ${headers.ECO || 'Master'}`,
              result: headers.Result || '*',
              moves,
              source: 'Chess.com Live',
              speed: `${g.timeClass.toUpperCase()} ${g.timeControl}`,
              externalUrl: g.url,
            });
          }
        } catch {
          // skip unparseable PGN
        }
      }

      const streamers =
        json.streamers && json.streamers.length > 0
          ? json.streamers
          : FALLBACK_CHESSCOM_STREAMERS;
      const games = parsedGames.length > 0 ? parsedGames : FALLBACK_CHESSCOM_GAMES;

      return {
        streamers,
        games,
        fromLiveApi: Boolean(json.fromLiveApi),
      };
    }
  } catch {
    // fallback below
  }

  return {
    streamers: FALLBACK_CHESSCOM_STREAMERS,
    games: FALLBACK_CHESSCOM_GAMES,
    fromLiveApi: false,
  };
}

interface LichessTournamentRaw {
  id: string;
  fullName?: string;
  nbPlayers?: number;
  minutes?: number;
  clock?: { limit?: number; increment?: number };
  perf?: { name?: string };
  winner?: { name?: string };
  startsAt?: number;
}

export async function fetchLichessLiveTournaments(): Promise<{
  tournaments: LichessTournamentItem[];
  fromLiveApi: boolean;
}> {
  try {
    const res = await fetchWithTimeout('/api/streams/lichess/tournaments', {
      headers: { Accept: 'application/json' },
    });
    if (!res.ok) throw new Error(`HTTP ${res.status}`);
    const wrapped = (await res.json()) as {
      data?: {
        started?: LichessTournamentRaw[];
        created?: LichessTournamentRaw[];
        finished?: LichessTournamentRaw[];
      };
      fromLiveApi?: boolean;
    };
    const data = wrapped.data;
    if (!data) throw new Error('No live tournament payload');

    const mapItem = (
      t: LichessTournamentRaw,
      status: LichessTournamentItem['status']
    ): LichessTournamentItem => {
      const mins = t.clock?.limit ? Math.round(t.clock.limit / 60) : 3;
      const inc = t.clock?.increment ?? 0;
      return {
        id: t.id,
        name: t.fullName ?? `Lichess Arena ${t.id}`,
        status,
        nbPlayers: t.nbPlayers ?? 0,
        minutes: t.minutes ?? 60,
        clockLabel: `${mins}+${inc}`,
        perfName: t.perf?.name ?? 'Arena',
        winnerName: t.winner?.name,
        startsAt: t.startsAt,
        url: `https://lichess.org/tournament/${t.id}`,
      };
    };

    const started = (data.started ?? []).slice(0, 6).map((t) => mapItem(t, 'started'));
    const created = (data.created ?? []).slice(0, 3).map((t) => mapItem(t, 'created'));
    const finished = (data.finished ?? []).slice(0, 3).map((t) => mapItem(t, 'finished'));
    const combined = [...started, ...finished, ...created];

    if (combined.length > 0) {
      return { tournaments: combined, fromLiveApi: Boolean(wrapped.fromLiveApi) };
    }
  } catch {
    // fallback below
  }

  return { tournaments: FALLBACK_TOURNAMENTS, fromLiveApi: false };
}

export async function fetchLichessTournamentGames(
  tournamentId: string,
  tournamentName: string
): Promise<{ games: WatchableGame[]; fromLiveApi: boolean }> {
  try {
    const res = await fetchWithTimeout(
      `/api/streams/lichess/tournament/${encodeURIComponent(tournamentId)}/games`,
      { headers: { Accept: 'application/json' } },
      6500
    );
    if (!res.ok) throw new Error(`HTTP ${res.status}`);
    const payload = (await res.json()) as { ndjson?: string; fromLiveApi?: boolean };
    const parsed = parseNdjsonLines<LichessExportGame>(payload.ndjson ?? '');
    const games = parsed
      .map((g, idx) =>
        mapExportedGameToWatchable(g, tournamentName, `Top Board #${idx + 1}`, 'Lichess Tournament')
      )
      .filter((g): g is WatchableGame => g !== null);

    if (games.length > 0) {
      return { games, fromLiveApi: Boolean(payload.fromLiveApi) };
    }
  } catch {
    // fallback below
  }

  return {
    games: FALLBACK_LICHESS_GAMES.slice(0, 2).map((g) => ({
      ...g,
      event: tournamentName,
      source: 'Lichess Tournament',
    })),
    fromLiveApi: false,
  };
}

export async function fetchLichessDailyPuzzle(): Promise<{
  puzzle: ChessPuzzle | null;
  fromLiveApi: boolean;
}> {
  try {
    const res = await fetchWithTimeout('https://lichess.org/api/puzzle/daily', {
      headers: { Accept: 'application/json' },
    });
    if (!res.ok) throw new Error(`HTTP ${res.status}`);
    const payload = (await res.json()) as Parameters<typeof parseLichessPuzzlePayload>[0];
    const puzzle = parseLichessPuzzlePayload(payload);
    if (puzzle) {
      return { puzzle, fromLiveApi: true };
    }
  } catch {
    // fallback handled by caller
  }
  return { puzzle: null, fromLiveApi: false };
}
