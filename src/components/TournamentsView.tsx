import React, { useEffect, useMemo, useRef, useState } from 'react';
import { Chess, Color, PieceSymbol, Square } from 'chess.js';
import { AVATARS, OPPONENTS, PlayerProfile, TIME_CONTROLS } from '../data/matchData';
import { PastMatchRecord } from '../data/matchHistoryData';
import { pickBestMove } from '../engine/chessBot';
import {
  createTournamentPlayerFromProfile,
  generateRoundPairings,
  rankTournamentPlayers,
  simulateAiMatchResult,
  TournamentFormat,
  TournamentPairing,
  TournamentPlayer,
  TournamentState,
} from '../engine/tournamentRules';
import { formatMatchClock, isUrgentClock } from '../utils/clock';
import { playChessSound } from '../utils/sound';
import { Chessboard } from './Chessboard';
import { PlayerAvatar } from './PlayerAvatar';
import { AppSettings } from './SettingsModal';

interface TournamentsViewProps {
  settings: AppSettings;
  userRating: number;
  onUpdateRating: (
    delta: number,
    meta?: { opponent: string; result: 'Win' | 'Draw' | 'Loss'; timeControl: string }
  ) => void;
  onRecordMatch?: (record: Omit<PastMatchRecord, 'id' | 'date' | 'ratingAfter'>) => void;
}

const FORMAT_LABELS: Record<TournamentFormat, { title: string; subtitle: string }> = {
  swiss: {
    title: 'Swiss System',
    subtitle: 'Score-grouped pairings · Ranked by Points, Buchholz & Sonneborn-Berger',
  },
  round_robin: {
    title: 'Round Robin',
    subtitle: 'Berger schedule (everyone plays everyone) · Ranked by Points & Sonneborn-Berger',
  },
  knockout: {
    title: 'Single Elimination',
    subtitle: 'Bracket knockout · Sudden-death elimination each round',
  },
  arena: {
    title: 'Arena',
    subtitle: '2 pts Win · 1 pt Draw · +1 pt streak bonus on 3+ consecutive wins',
  },
};

function makeInitialTournaments(userRating: number): TournamentState[] {
  const userPlayer: TournamentPlayer = {
    id: 'elena-user',
    name: 'Elena Vance',
    rating: userRating,
    country: 'US',
    avatar: AVATARS.elena,
    isUser: true,
    botDepth: 2,
    engineStyle: 'human_calibrated',
    points: 0,
    arenaPoints: 0,
    streak: 0,
    wins: 0,
    draws: 0,
    losses: 0,
    buchholz: 0,
    sonnebornBerger: 0,
    performanceRating: userRating,
    eliminated: false,
    opponentsPlayed: [],
    colorsHistory: [],
  };

  const swissRosterIds = [
    'marcus',
    'sofia',
    'viktor',
    'fm-novak',
    'im-alvarez',
    'amara',
    'gm-kuroda',
  ];
  const swissPlayers = [
    userPlayer,
    ...swissRosterIds
      .map((id) => OPPONENTS.find((o) => o.id === id))
      .filter((p): p is PlayerProfile => Boolean(p))
      .map(createTournamentPlayerFromProfile),
  ];

  const r1Swiss = generateRoundPairings(swissPlayers, [], 1, 'swiss');

  const engineRosterIds = [
    'stockfish-17',
    'lc0-beta',
    'torch-beta',
    'komodo-dragon',
    'berserk-beta',
    'stockfish-16',
    'gm-kuroda',
  ];
  const enginePlayers = [
    { ...userPlayer },
    ...engineRosterIds
      .map((id) => OPPONENTS.find((o) => o.id === id))
      .filter((p): p is PlayerProfile => Boolean(p))
      .map(createTournamentPlayerFromProfile),
  ];
  const r1Engine = generateRoundPairings(enginePlayers, [], 1, 'round_robin');

  return [
    {
      id: 'tourn-club-swiss',
      name: 'chessall3gna Club Swiss',
      format: 'swiss',
      rated: true,
      timeControlId: '3|2',
      timeControlLabel: '3|2 Blitz',
      totalRounds: 5,
      currentRound: 1,
      status: 'active',
      players: swissPlayers,
      pairings: r1Swiss,
    },
    {
      id: 'tourn-engine-cup',
      name: 'Best of Best Engine Invitational',
      format: 'round_robin',
      rated: false,
      timeControlId: '5|0',
      timeControlLabel: '5|0 Blitz',
      totalRounds: 7,
      currentRound: 1,
      status: 'active',
      players: enginePlayers,
      pairings: r1Engine,
    },
  ];
}

export const TournamentsView: React.FC<TournamentsViewProps> = ({
  settings,
  userRating,
  onUpdateRating,
  onRecordMatch,
}) => {
  const [tournaments, setTournaments] = useState<TournamentState[]>(() =>
    makeInitialTournaments(userRating)
  );
  const [selectedTournamentId, setSelectedTournamentId] = useState<string>('tourn-club-swiss');
  const [viewMode, setViewMode] = useState<'dashboard' | 'create'>('dashboard');
  const [inspectRound, setInspectRound] = useState<number>(1);

  // Create Tournament Form State
  const [newName, setNewName] = useState<string>('Friday Night GrandSwiss');
  const [newFormat, setNewFormat] = useState<TournamentFormat>('swiss');
  const [newTimeControlId, setNewTimeControlId] = useState<string>('3|2');
  const [newRated, setNewRated] = useState<boolean>(true);
  const [newSwissRounds, setNewSwissRounds] = useState<number>(5);
  const [selectedParticipantIds, setSelectedParticipantIds] = useState<string[]>([
    'marcus',
    'sofia',
    'viktor',
    'fm-novak',
    'im-alvarez',
    'stockfish-17',
    'lc0-beta',
  ]);

  // Active Tournament Match Runner State
  const [activeMatch, setActiveMatch] = useState<{
    tournamentId: string;
    pairingId: string;
    userColor: Color;
    opponent: TournamentPlayer;
    rated: boolean;
    timeControlInitialMs: number;
    timeControlIncMs: number;
  } | null>(null);

  const [matchFen, setMatchFen] = useState<string>(() => new Chess().fen());
  const [matchLastMove, setMatchLastMove] = useState<{ from: string; to: string } | null>(null);
  const [matchMoves, setMatchMoves] = useState<string[]>([]);
  const [whiteMs, setWhiteMs] = useState<number>(180_000);
  const [blackMs, setBlackMs] = useState<number>(180_000);
  const whiteMsRef = useRef<number>(180_000);
  const blackMsRef = useRef<number>(180_000);
  const lastClockTickRef = useRef<number>(Date.now());
  const [matchResultBanner, setMatchResultBanner] = useState<string | null>(null);
  const botTimerRef = useRef<number | null>(null);

  const activeTournament = useMemo(
    () => tournaments.find((t) => t.id === selectedTournamentId) ?? tournaments[0],
    [tournaments, selectedTournamentId]
  );

  const rankedPlayers = useMemo(() => {
    if (!activeTournament) return [];
    return rankTournamentPlayers(
      activeTournament.players,
      activeTournament.pairings,
      activeTournament.format
    );
  }, [activeTournament]);

  const playerById = useMemo(() => {
    const map = new Map<string, TournamentPlayer>();
    rankedPlayers.forEach((p) => map.set(p.id, p));
    return map;
  }, [rankedPlayers]);

  const currentRoundPairings = useMemo(() => {
    if (!activeTournament) return [];
    return activeTournament.pairings.filter((p) => p.round === inspectRound);
  }, [activeTournament, inspectRound]);

  const allCurrentRoundDone = useMemo(() => {
    if (!activeTournament) return false;
    const roundGames = activeTournament.pairings.filter(
      (p) => p.round === activeTournament.currentRound
    );
    return roundGames.length > 0 && roundGames.every((p) => p.result !== null);
  }, [activeTournament]);

  const applyPresetRoster = (preset: 'club' | 'engines' | 'casual') => {
    if (preset === 'club') {
      setSelectedParticipantIds([
        'marcus',
        'sofia',
        'viktor',
        'amara',
        'fm-novak',
        'im-alvarez',
        'gm-kuroda',
      ]);
    } else if (preset === 'engines') {
      setSelectedParticipantIds([
        'stockfish-17',
        'komodo-dragon',
        'lc0-beta',
        'torch-beta',
        'berserk-beta',
        'stockfish-16',
        'gm-kuroda',
      ]);
    } else {
      setSelectedParticipantIds([
        'liam-casual',
        'nora-starter',
        'practice-sparring',
        'amara',
        'viktor',
      ]);
    }
  };

  const handleCreateTournament = (e: React.FormEvent) => {
    e.preventDefault();
    if (selectedParticipantIds.length < 3) return;

    const tc = TIME_CONTROLS.find((t) => t.id === newTimeControlId) ?? TIME_CONTROLS[1];
    const userPlayer: TournamentPlayer = {
      id: 'elena-user',
      name: 'Elena Vance',
      rating: userRating,
      country: 'US',
      avatar: AVATARS.elena,
      isUser: true,
      botDepth: 2,
      engineStyle: 'human_calibrated',
      points: 0,
      arenaPoints: 0,
      streak: 0,
      wins: 0,
      draws: 0,
      losses: 0,
      buchholz: 0,
      sonnebornBerger: 0,
      performanceRating: userRating,
      eliminated: false,
      opponentsPlayed: [],
      colorsHistory: [],
    };

    const roster: TournamentPlayer[] = [
      userPlayer,
      ...selectedParticipantIds
        .map((id) => OPPONENTS.find((o) => o.id === id))
        .filter((p): p is PlayerProfile => Boolean(p))
        .map(createTournamentPlayerFromProfile),
    ];

    const totalRounds =
      newFormat === 'round_robin'
        ? roster.length % 2 === 0
          ? roster.length - 1
          : roster.length
        : newFormat === 'knockout'
        ? Math.max(1, Math.ceil(Math.log2(roster.length)))
        : newSwissRounds;

    const r1 = generateRoundPairings(roster, [], 1, newFormat);
    const created: TournamentState = {
      id: `tourn-${Date.now()}`,
      name: newName.trim() || 'chessall3gna Open',
      format: newFormat,
      rated: newRated,
      timeControlId: tc.id,
      timeControlLabel: tc.label,
      totalRounds,
      currentRound: 1,
      status: 'active',
      players: roster,
      pairings: r1,
    };

    setTournaments((prev) => [created, ...prev]);
    setSelectedTournamentId(created.id);
    setInspectRound(1);
    setViewMode('dashboard');
  };

  const recordMatchOutcome = (
    tournamentId: string,
    pairingId: string,
    result: '1-0' | '0-1' | '1/2-1/2',
    reason: string,
    rated: boolean,
    userColor?: Color,
    oppRating?: number,
    movesOverride?: string[]
  ) => {
    setTournaments((prev) =>
      prev.map((t) => {
        if (t.id !== tournamentId) return t;
        const updatedPairings = t.pairings.map((p) =>
          p.id === pairingId ? { ...p, result, reason } : p
        );
        const updatedPlayers = rankTournamentPlayers(t.players, updatedPairings, t.format);
        return {
          ...t,
          players: updatedPlayers,
          pairings: updatedPairings,
        };
      })
    );

    if (userColor && oppRating !== undefined) {
      const userWon =
        (userColor === 'w' && result === '1-0') || (userColor === 'b' && result === '0-1');
      const drew = result === '1/2-1/2';
      const expected = 1 / (1 + Math.pow(10, (oppRating - userRating) / 400));
      const actual = userWon ? 1 : drew ? 0.5 : 0;
      const delta = rated ? Math.round(16 * (actual - expected)) : 0;
      const tourn = tournaments.find((t) => t.id === tournamentId);
      const oppName = activeMatch?.opponent.name ?? 'Tournament Opponent';
      const tcLabel = tourn?.timeControlLabel ?? '3|2 Blitz';

      if (rated && delta !== 0) {
        onUpdateRating(delta, {
          opponent: `${oppName} (${tourn?.name ?? 'Tournament'})`,
          result: userWon ? 'Win' : drew ? 'Draw' : 'Loss',
          timeControl: tcLabel,
        });
      }

      const moves = movesOverride ?? matchMoves;
      if (onRecordMatch && moves.length > 0) {
        onRecordMatch({
          opponent: `${oppName} (${tourn?.name ?? 'Tournament'})`,
          opponentRating: oppRating,
          userColor,
          result: userWon ? 'Win' : drew ? 'Draw' : 'Loss',
          score: result === '1-0' ? '1–0' : result === '0-1' ? '0–1' : '½–½',
          reason,
          timeControl: tcLabel,
          rated,
          ratingDelta: delta,
          opening: 'Tournament Game',
          moves,
        });
      }
    }
  };

  const handleSimulateRoundAiGames = (tournament: TournamentState) => {
    const updatedPairings = tournament.pairings.map((p) => {
      if (p.round !== tournament.currentRound || p.result !== null) return p;
      const w = tournament.players.find((pl) => pl.id === p.whiteId);
      const b = p.blackId ? tournament.players.find((pl) => pl.id === p.blackId) : undefined;
      if (!w || !b) return p;
      // Leave the user's own board untouched unless user isn't in it
      if (w.isUser || b.isUser) return p;
      const sim = simulateAiMatchResult(w, b, tournament.format);
      return { ...p, result: sim.result, reason: sim.reason };
    });

    setTournaments((prev) =>
      prev.map((t) =>
        t.id === tournament.id
          ? {
              ...t,
              pairings: updatedPairings,
              players: rankTournamentPlayers(t.players, updatedPairings, t.format),
            }
          : t
      )
    );
  };

  const handleAdvanceRound = (tournament: TournamentState) => {
    if (tournament.currentRound >= tournament.totalRounds) {
      setTournaments((prev) =>
        prev.map((t) => (t.id === tournament.id ? { ...t, status: 'completed' } : t))
      );
      return;
    }

    const nextRound = tournament.currentRound + 1;
    const ranked = rankTournamentPlayers(tournament.players, tournament.pairings, tournament.format);
    const nextPairings = generateRoundPairings(
      ranked,
      tournament.pairings,
      nextRound,
      tournament.format
    );

    if (nextPairings.length === 0) {
      setTournaments((prev) =>
        prev.map((t) => (t.id === tournament.id ? { ...t, status: 'completed' } : t))
      );
      return;
    }

    setTournaments((prev) =>
      prev.map((t) =>
        t.id === tournament.id
          ? {
              ...t,
              currentRound: nextRound,
              players: ranked,
              pairings: [...t.pairings, ...nextPairings],
            }
          : t
      )
    );
    setInspectRound(nextRound);
  };

  const launchUserPairingMatch = (tournament: TournamentState, pairing: TournamentPairing) => {
    const white = playerById.get(pairing.whiteId);
    const black = pairing.blackId ? playerById.get(pairing.blackId) : undefined;
    if (!white || !black) return;

    const userColor: Color = white.isUser ? 'w' : 'b';
    const opponent = userColor === 'w' ? black : white;
    const tc = TIME_CONTROLS.find((t) => t.id === tournament.timeControlId) ?? TIME_CONTROLS[1];

    if (botTimerRef.current) {
      window.clearTimeout(botTimerRef.current);
      botTimerRef.current = null;
    }

    setActiveMatch({
      tournamentId: tournament.id,
      pairingId: pairing.id,
      userColor,
      opponent,
      rated: tournament.rated,
      timeControlInitialMs: tc.initialMs,
      timeControlIncMs: tc.incrementMs,
    });
    setMatchFen(new Chess().fen());
    setMatchLastMove(null);
    setMatchMoves([]);
    whiteMsRef.current = tc.initialMs;
    blackMsRef.current = tc.initialMs;
    lastClockTickRef.current = Date.now();
    setWhiteMs(tc.initialMs);
    setBlackMs(tc.initialMs);
    setMatchResultBanner(null);
  };

  // Embedded tournament match clock & bot turn (real-time Date.now() delta)
  const matchChess = useMemo(() => new Chess(matchFen), [matchFen]);
  const matchTurn = matchChess.turn();

  useEffect(() => {
    if (!activeMatch || matchResultBanner) return;
    lastClockTickRef.current = Date.now();
    const interval = window.setInterval(() => {
      const now = Date.now();
      const elapsed = Math.max(0, now - lastClockTickRef.current);
      lastClockTickRef.current = now;

      if (matchTurn === 'w') {
        const nextMs = Math.max(0, whiteMsRef.current - elapsed);
        whiteMsRef.current = nextMs;
        setWhiteMs(nextMs);
        if (nextMs <= 0) {
          setMatchResultBanner('0-1 · Black wins on time');
          recordMatchOutcome(
            activeMatch.tournamentId,
            activeMatch.pairingId,
            '0-1',
            'Time forfeit',
            activeMatch.rated,
            activeMatch.userColor,
            activeMatch.opponent.rating
          );
        }
      } else {
        const nextMs = Math.max(0, blackMsRef.current - elapsed);
        blackMsRef.current = nextMs;
        setBlackMs(nextMs);
        if (nextMs <= 0) {
          setMatchResultBanner('1-0 · White wins on time');
          recordMatchOutcome(
            activeMatch.tournamentId,
            activeMatch.pairingId,
            '1-0',
            'Time forfeit',
            activeMatch.rated,
            activeMatch.userColor,
            activeMatch.opponent.rating
          );
        }
      }
    }, 50);
    return () => window.clearInterval(interval);
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [activeMatch, matchResultBanner, matchTurn]);

  useEffect(() => {
    if (!activeMatch || matchResultBanner) return;
    const botColor: Color = activeMatch.userColor === 'w' ? 'b' : 'w';
    if (matchTurn !== botColor) return;

    botTimerRef.current = window.setTimeout(() => {
      const move = pickBestMove(matchFen, {
        depth: activeMatch.opponent.botDepth,
        rating: activeMatch.opponent.rating,
        style: activeMatch.opponent.engineStyle,
      });
      if (!move) return;

      const next = new Chess(matchFen);
      const res = next.move(move);
      if (!res) return;

      const now = Date.now();
      const elapsed = Math.max(0, now - lastClockTickRef.current);
      lastClockTickRef.current = now;

      const updatedMoves = [...matchMoves, res.san];
      setMatchFen(next.fen());
      setMatchLastMove({ from: res.from, to: res.to });
      setMatchMoves(updatedMoves);
      if (botColor === 'w') {
        const nextW = Math.max(0, whiteMsRef.current - elapsed) + activeMatch.timeControlIncMs;
        whiteMsRef.current = nextW;
        setWhiteMs(nextW);
      } else {
        const nextB = Math.max(0, blackMsRef.current - elapsed) + activeMatch.timeControlIncMs;
        blackMsRef.current = nextB;
        setBlackMs(nextB);
      }

      playChessSound(res.captured ? 'capture' : 'move', settings.soundEnabled);

      if (next.isGameOver()) {
        const result: '1-0' | '0-1' | '1/2-1/2' = next.isCheckmate()
          ? next.turn() === 'b'
            ? '1-0'
            : '0-1'
          : '1/2-1/2';
        const reason = next.isCheckmate() ? 'Checkmate' : 'Draw';
        setMatchResultBanner(`${result} · ${reason}`);
        recordMatchOutcome(
          activeMatch.tournamentId,
          activeMatch.pairingId,
          result,
          reason,
          activeMatch.rated,
          activeMatch.userColor,
          activeMatch.opponent.rating,
          updatedMoves
        );
        playChessSound('gameover', settings.soundEnabled);
      }
    }, 140);

    return () => {
      if (botTimerRef.current) {
        window.clearTimeout(botTimerRef.current);
        botTimerRef.current = null;
      }
    };
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [activeMatch, matchFen, matchTurn, matchResultBanner]);

  const handleTournamentBoardMove = (from: Square, to: Square, promotion?: PieceSymbol): boolean => {
    if (!activeMatch || matchResultBanner) return false;
    if (matchTurn !== activeMatch.userColor) return false;

    const next = new Chess(matchFen);
    try {
      const res = next.move({ from, to, promotion });
      if (!res) return false;

      const now = Date.now();
      const elapsed = Math.max(0, now - lastClockTickRef.current);
      lastClockTickRef.current = now;

      const updatedMoves = [...matchMoves, res.san];
      setMatchFen(next.fen());
      setMatchLastMove({ from: res.from, to: res.to });
      setMatchMoves(updatedMoves);
      if (activeMatch.userColor === 'w') {
        const nextW = Math.max(0, whiteMsRef.current - elapsed) + activeMatch.timeControlIncMs;
        whiteMsRef.current = nextW;
        setWhiteMs(nextW);
      } else {
        const nextB = Math.max(0, blackMsRef.current - elapsed) + activeMatch.timeControlIncMs;
        blackMsRef.current = nextB;
        setBlackMs(nextB);
      }

      playChessSound(res.captured ? 'capture' : 'move', settings.soundEnabled);

      if (next.isGameOver()) {
        const result: '1-0' | '0-1' | '1/2-1/2' = next.isCheckmate()
          ? next.turn() === 'b'
            ? '1-0'
            : '0-1'
          : '1/2-1/2';
        const reason = next.isCheckmate() ? 'Checkmate' : 'Draw';
        setMatchResultBanner(`${result} · ${reason}`);
        recordMatchOutcome(
          activeMatch.tournamentId,
          activeMatch.pairingId,
          result,
          reason,
          activeMatch.rated,
          activeMatch.userColor,
          activeMatch.opponent.rating,
          updatedMoves
        );
        playChessSound('gameover', settings.soundEnabled);
      }
      return true;
    } catch {
      return false;
    }
  };

  return (
    <div className="w-full max-w-[1120px] flex flex-col gap-gutter-lg">
      {/* Top Tournament Bar */}
      <div className="flex flex-wrap items-center justify-between gap-gutter-md">
        <div>
          <h1 className="font-headline text-headline-md text-light-on-surface dark:text-dark-on-surface">
            Tournaments &amp; Auto-Ranked Events
          </h1>
          <p className="font-body text-body-md text-light-on-surface-variant dark:text-dark-on-surface-variant">
            Compete in Swiss, Round Robin, Knockout, or Arena formats with FIDE tiebreak rankings
          </p>
        </div>

        <div className="flex items-center gap-gutter-sm">
          {viewMode === 'dashboard' ? (
            <button
              type="button"
              onClick={() => setViewMode('create')}
              className="inline-flex items-center gap-gutter-xs px-gutter-md py-gutter-sm min-h-[40px] rounded bg-light-primary text-light-on-primary font-body text-label-lg hover:bg-light-primary-container transition-colors whitespace-nowrap"
            >
              <span className="material-symbols-outlined text-[18px]" aria-hidden="true">
                add
              </span>
              <span>Create tournament</span>
            </button>
          ) : (
            <button
              type="button"
              onClick={() => setViewMode('dashboard')}
              className="inline-flex items-center gap-gutter-xs px-gutter-md py-gutter-sm min-h-[40px] rounded bg-light-surface-container-lowest dark:bg-dark-surface-container-low border border-light-outline-variant dark:border-dark-outline-variant text-light-on-surface dark:text-dark-on-surface font-body text-label-lg hover:bg-light-surface-container transition-colors whitespace-nowrap"
            >
              Back to tournaments
            </button>
          )}
        </div>
      </div>

      {/* Create Tournament Form */}
      {viewMode === 'create' && (
        <form
          onSubmit={handleCreateTournament}
          className="rounded-md bg-light-surface-container-lowest dark:bg-dark-surface-container-low border border-light-outline-variant dark:border-dark-outline-variant p-gutter-lg flex flex-col gap-gutter-lg"
        >
          <div className="grid grid-cols-1 md:grid-cols-2 gap-gutter-md">
            <div>
              <label
                htmlFor="tourn-name"
                className="block font-body text-label-md text-light-on-surface-variant dark:text-dark-on-surface-variant mb-gutter-xs"
              >
                Tournament Name
              </label>
              <input
                id="tourn-name"
                type="text"
                required
                value={newName}
                onChange={(e) => setNewName(e.target.value)}
                className="w-full rounded border border-light-outline-variant dark:border-dark-outline-variant bg-light-surface-container-lowest dark:bg-dark-surface-container px-gutter-sm py-gutter-xs font-body text-body-md text-light-on-surface dark:text-dark-on-surface focus:border-light-primary focus:outline-none focus:ring-1 focus:ring-light-primary"
              />
            </div>

            <div className="grid grid-cols-2 gap-gutter-sm">
              <div>
                <p className="font-body text-label-md text-light-on-surface-variant dark:text-dark-on-surface-variant mb-gutter-xs">
                  Time Control
                </p>
                <select
                  value={newTimeControlId}
                  onChange={(e) => setNewTimeControlId(e.target.value)}
                  className="w-full rounded border border-light-outline-variant dark:border-dark-outline-variant bg-light-surface-container-lowest dark:bg-dark-surface-container px-gutter-sm py-gutter-xs font-body text-body-md text-light-on-surface dark:text-dark-on-surface"
                >
                  {TIME_CONTROLS.map((tc) => (
                    <option key={tc.id} value={tc.id}>
                      {tc.label} ({tc.description})
                    </option>
                  ))}
                </select>
              </div>

              <div>
                <p className="font-body text-label-md text-light-on-surface-variant dark:text-dark-on-surface-variant mb-gutter-xs">
                  Rating Mode
                </p>
                <div className="grid grid-cols-2 gap-1 p-1 rounded bg-light-surface-container dark:bg-dark-surface-container border border-light-outline-variant dark:border-dark-outline-variant">
                  <button
                    type="button"
                    onClick={() => setNewRated(true)}
                    className={`py-1 rounded-sm font-body text-label-md ${
                      newRated
                        ? 'bg-light-surface-container-lowest dark:bg-dark-surface-container-high text-light-on-surface dark:text-dark-on-surface shadow-sm'
                        : 'text-light-on-surface-variant'
                    }`}
                  >
                    Rated
                  </button>
                  <button
                    type="button"
                    onClick={() => setNewRated(false)}
                    className={`py-1 rounded-sm font-body text-label-md ${
                      !newRated
                        ? 'bg-light-surface-container-lowest dark:bg-dark-surface-container-high text-light-on-surface dark:text-dark-on-surface shadow-sm'
                        : 'text-light-on-surface-variant'
                    }`}
                  >
                    Unrated
                  </button>
                </div>
              </div>
            </div>
          </div>

          {/* Format Selection */}
          <div>
            <p className="font-body text-label-md text-light-on-surface-variant dark:text-dark-on-surface-variant mb-gutter-xs">
              Competition Format
            </p>
            <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-gutter-sm">
              {(Object.keys(FORMAT_LABELS) as TournamentFormat[]).map((fmt) => (
                <button
                  key={fmt}
                  type="button"
                  onClick={() => setNewFormat(fmt)}
                  className={`p-gutter-sm rounded border text-left transition-colors ${
                    newFormat === fmt
                      ? 'bg-light-surface-variant dark:bg-dark-surface-variant border-light-primary dark:border-dark-primary'
                      : 'bg-light-surface-container-low dark:bg-dark-surface-container border-light-outline-variant dark:border-dark-outline-variant'
                  }`}
                >
                  <p className="font-headline text-label-lg text-light-on-surface dark:text-dark-on-surface">
                    {FORMAT_LABELS[fmt].title}
                  </p>
                  <p className="font-body text-label-sm text-light-on-surface-variant dark:text-dark-on-surface-variant mt-0.5">
                    {FORMAT_LABELS[fmt].subtitle}
                  </p>
                </button>
              ))}
            </div>
          </div>

          {(newFormat === 'swiss' || newFormat === 'arena') && (
            <div className="flex items-center gap-gutter-md">
              <span className="font-body text-label-md text-light-on-surface-variant dark:text-dark-on-surface-variant">
                Number of Rounds:
              </span>
              <div className="flex items-center gap-gutter-xs">
                {[3, 5, 7].map((r) => (
                  <button
                    key={r}
                    type="button"
                    onClick={() => setNewSwissRounds(r)}
                    className={`px-3 py-1 rounded border font-mono text-label-md tabular-nums ${
                      newSwissRounds === r
                        ? 'bg-light-primary text-light-on-primary border-light-primary'
                        : 'bg-light-surface-container-low dark:bg-dark-surface-container border-light-outline-variant dark:border-dark-outline-variant text-light-on-surface dark:text-dark-on-surface'
                    }`}
                  >
                    {r} Rounds
                  </button>
                ))}
              </div>
            </div>
          )}

          {/* Participant Field Builder */}
          <div>
            <div className="flex flex-wrap items-center justify-between gap-gutter-sm mb-gutter-xs">
              <p className="font-body text-label-md text-light-on-surface-variant dark:text-dark-on-surface-variant">
                Field ({selectedParticipantIds.length + 1} players including Elena Vance)
              </p>
              <div className="flex flex-wrap items-center gap-gutter-xs">
                <button
                  type="button"
                  onClick={() => applyPresetRoster('club')}
                  className="px-2.5 py-1 rounded bg-light-surface-container dark:bg-dark-surface-container text-label-sm font-body text-light-on-surface dark:text-dark-on-surface hover:bg-light-surface-variant"
                >
                  Preset: Club &amp; Masters
                </button>
                <button
                  type="button"
                  onClick={() => applyPresetRoster('engines')}
                  className="px-2.5 py-1 rounded bg-light-surface-container dark:bg-dark-surface-container text-label-sm font-body text-light-on-surface dark:text-dark-on-surface hover:bg-light-surface-variant"
                >
                  Preset: Best of Best Engines
                </button>
                <button
                  type="button"
                  onClick={() => applyPresetRoster('casual')}
                  className="px-2.5 py-1 rounded bg-light-surface-container dark:bg-dark-surface-container text-label-sm font-body text-light-on-surface dark:text-dark-on-surface hover:bg-light-surface-variant"
                >
                  Preset: Casual &amp; Unrated
                </button>
              </div>
            </div>

            <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 gap-gutter-xs max-h-[240px] overflow-y-auto p-1">
              {OPPONENTS.map((opp) => {
                const selected = selectedParticipantIds.includes(opp.id);
                return (
                  <button
                    key={opp.id}
                    type="button"
                    onClick={() =>
                      setSelectedParticipantIds((prev) =>
                        prev.includes(opp.id) ? prev.filter((id) => id !== opp.id) : [...prev, opp.id]
                      )
                    }
                    className={`flex items-center justify-between px-gutter-sm py-gutter-xs rounded border text-left transition-colors ${
                      selected
                        ? 'bg-light-surface-variant dark:bg-dark-surface-variant border-light-primary dark:border-dark-primary'
                        : 'bg-light-surface-container-low dark:bg-dark-surface-container border-light-outline-variant dark:border-dark-outline-variant opacity-75'
                    }`}
                  >
                    <div className="min-w-0">
                      <p className="font-headline text-label-md text-light-on-surface dark:text-dark-on-surface truncate">
                        {opp.title ? `${opp.title} ` : ''}
                        {opp.name}
                      </p>
                      <p className="font-body text-label-sm text-light-on-surface-variant dark:text-dark-on-surface-variant truncate">
                        {opp.badgeLabel}
                      </p>
                    </div>
                    <span className="font-mono text-label-sm text-light-on-surface dark:text-dark-on-surface tabular-nums ml-2">
                      {opp.rating}
                    </span>
                  </button>
                );
              })}
            </div>
          </div>

          <div className="flex items-center justify-end gap-gutter-sm pt-gutter-sm border-t border-light-outline-variant dark:border-dark-outline-variant">
            <button
              type="button"
              onClick={() => setViewMode('dashboard')}
              className="px-gutter-md py-gutter-sm rounded border border-light-outline-variant dark:border-dark-outline-variant text-light-on-surface dark:text-dark-on-surface font-body text-label-lg"
            >
              Cancel
            </button>
            <button
              type="submit"
              disabled={selectedParticipantIds.length < 3}
              className="px-gutter-lg py-gutter-sm rounded bg-light-primary text-light-on-primary font-body text-label-lg hover:bg-light-primary-container disabled:opacity-40 transition-colors"
            >
              Launch Tournament
            </button>
          </div>
        </form>
      )}

      {/* Active Tournament Dashboard */}
      {viewMode === 'dashboard' && activeTournament && (
        <>
          {/* Tournament Selector Strip */}
          <div className="flex flex-wrap items-center gap-gutter-xs">
            {tournaments.map((t) => (
              <button
                key={t.id}
                type="button"
                onClick={() => {
                  setSelectedTournamentId(t.id);
                  setInspectRound(t.currentRound);
                }}
                className={`px-gutter-md py-gutter-xs rounded border font-body text-label-md transition-colors ${
                  activeTournament.id === t.id
                    ? 'bg-light-primary text-light-on-primary border-light-primary'
                    : 'bg-light-surface-container-lowest dark:bg-dark-surface-container-low border-light-outline-variant dark:border-dark-outline-variant text-light-on-surface dark:text-dark-on-surface hover:bg-light-surface-container'
                }`}
              >
                {t.name} · {FORMAT_LABELS[t.format].title}
              </button>
            ))}
          </div>

          <div className="grid grid-cols-1 lg:grid-cols-[minmax(0,1fr)_400px] gap-gutter-lg items-start">
            {/* Left: Auto-Ranked FIDE Standings Table */}
            <section className="rounded-md bg-light-surface-container-lowest dark:bg-dark-surface-container-low border border-light-outline-variant dark:border-dark-outline-variant overflow-hidden">
              <header className="px-gutter-lg py-gutter-md border-b border-light-outline-variant dark:border-dark-outline-variant flex flex-wrap items-center justify-between gap-gutter-sm">
                <div>
                  <h2 className="font-headline text-title-lg text-light-on-surface dark:text-dark-on-surface">
                    {activeTournament.name}
                  </h2>
                  <p className="font-body text-label-sm text-light-on-surface-variant dark:text-dark-on-surface-variant">
                    {FORMAT_LABELS[activeTournament.format].title} · {activeTournament.timeControlLabel} ·{' '}
                    {activeTournament.rated ? 'Rated' : 'Unrated'} · Round {activeTournament.currentRound} of{' '}
                    {activeTournament.totalRounds}
                  </p>
                </div>
                <span className="font-mono text-label-md font-bold text-light-primary dark:text-dark-primary">
                  {activeTournament.status === 'completed' ? 'Final Standings' : 'In Progress'}
                </span>
              </header>

              <div className="overflow-x-auto">
                <table className="w-full text-left border-collapse">
                  <thead className="bg-light-surface-container dark:bg-dark-surface-container text-light-on-surface-variant dark:text-dark-on-surface-variant font-body text-label-sm border-b border-light-outline-variant dark:border-dark-outline-variant">
                    <tr>
                      <th className="py-gutter-xs px-gutter-sm w-10">#</th>
                      <th className="py-gutter-xs px-gutter-sm">Player / Engine</th>
                      <th className="py-gutter-xs px-gutter-sm text-right">Rtg</th>
                      <th className="py-gutter-xs px-gutter-sm text-right">
                        {activeTournament.format === 'arena' ? 'Arena' : 'Pts'}
                      </th>
                      <th className="py-gutter-xs px-gutter-sm text-right" title="Buchholz Tiebreak">
                        BH
                      </th>
                      <th className="py-gutter-xs px-gutter-sm text-right" title="Sonneborn-Berger">
                        SB
                      </th>
                      <th className="py-gutter-xs px-gutter-sm text-right">W-D-L</th>
                      <th className="py-gutter-xs px-gutter-sm text-right">Perf</th>
                    </tr>
                  </thead>
                  <tbody className="font-mono text-mono-md tabular-nums">
                    {rankedPlayers.map((p, idx) => (
                      <tr
                        key={p.id}
                        className={`border-b border-light-outline-variant/60 dark:border-dark-outline-variant/60 last:border-b-0 ${
                          p.isUser
                            ? 'bg-light-surface-variant/60 dark:bg-dark-surface-variant/40'
                            : idx % 2 === 0
                            ? 'bg-light-surface-container-lowest dark:bg-dark-surface-container-lowest'
                            : 'bg-light-surface-container-low dark:bg-dark-surface-container-low'
                        }`}
                      >
                        <td className="py-2 px-gutter-sm font-bold text-light-on-surface dark:text-dark-on-surface">
                          {idx + 1}
                        </td>
                        <td className="py-2 px-gutter-sm font-body">
                          <div className="flex items-center gap-gutter-xs">
                            <span className="font-headline text-label-lg text-light-on-surface dark:text-dark-on-surface truncate">
                              {p.title ? `${p.title} ` : ''}
                              {p.name}
                            </span>
                            {p.isUser && (
                              <span className="font-body text-label-sm text-light-primary dark:text-dark-primary">
                                (You)
                              </span>
                            )}
                            {p.eliminated && (
                              <span className="font-body text-label-sm text-light-error dark:text-dark-error">
                                · Out
                              </span>
                            )}
                          </div>
                        </td>
                        <td className="py-2 px-gutter-sm text-right text-light-on-surface-variant dark:text-dark-on-surface-variant">
                          {p.rating}
                        </td>
                        <td className="py-2 px-gutter-sm text-right font-bold text-light-on-surface dark:text-dark-on-surface">
                          {activeTournament.format === 'arena'
                            ? p.arenaPoints
                            : p.points.toFixed(1)}
                        </td>
                        <td className="py-2 px-gutter-sm text-right text-light-on-surface-variant dark:text-dark-on-surface-variant">
                          {p.buchholz.toFixed(1)}
                        </td>
                        <td className="py-2 px-gutter-sm text-right text-light-on-surface-variant dark:text-dark-on-surface-variant">
                          {p.sonnebornBerger.toFixed(1)}
                        </td>
                        <td className="py-2 px-gutter-sm text-right text-light-on-surface-variant dark:text-dark-on-surface-variant">
                          {p.wins}-{p.draws}-{p.losses}
                        </td>
                        <td className="py-2 px-gutter-sm text-right text-light-on-surface-variant dark:text-dark-on-surface-variant">
                          {p.performanceRating}
                        </td>
                      </tr>
                    ))}
                  </tbody>
                </table>
              </div>
            </section>

            {/* Right: Round Pairings & Controls */}
            <aside className="rounded-md bg-light-surface-container-lowest dark:bg-dark-surface-container-low border border-light-outline-variant dark:border-dark-outline-variant p-gutter-lg flex flex-col gap-gutter-md">
              <div className="flex items-center justify-between gap-gutter-sm">
                <h3 className="font-headline text-title-md text-light-on-surface dark:text-dark-on-surface">
                  Round Pairings
                </h3>
                <div className="flex items-center gap-1">
                  {Array.from({ length: activeTournament.currentRound }, (_, i) => i + 1).map(
                    (r) => (
                      <button
                        key={r}
                        type="button"
                        onClick={() => setInspectRound(r)}
                        className={`px-2 py-1 rounded font-mono text-label-sm tabular-nums ${
                          inspectRound === r
                            ? 'bg-light-primary text-light-on-primary'
                            : 'bg-light-surface-container dark:bg-dark-surface-container text-light-on-surface-variant dark:text-dark-on-surface-variant'
                        }`}
                      >
                        R{r}
                      </button>
                    )
                  )}
                </div>
              </div>

              <div className="flex flex-col gap-gutter-xs">
                {currentRoundPairings.map((pair) => {
                  const white = playerById.get(pair.whiteId);
                  const black = pair.blackId ? playerById.get(pair.blackId) : undefined;
                  const includesUser = Boolean(white?.isUser || black?.isUser);

                  return (
                    <div
                      key={pair.id}
                      className={`p-gutter-sm rounded border flex flex-col gap-gutter-xs ${
                        includesUser
                          ? 'bg-light-surface-variant/40 dark:bg-dark-surface-variant/30 border-light-primary dark:border-dark-primary'
                          : 'bg-light-surface-container-low dark:bg-dark-surface-container border-light-outline-variant dark:border-dark-outline-variant'
                      }`}
                    >
                      <div className="flex items-center justify-between gap-gutter-xs">
                        <span className="font-mono text-label-sm text-light-on-surface-variant dark:text-dark-on-surface-variant">
                          Board {pair.boardNumber}
                        </span>
                        <span className="font-mono text-label-sm font-bold text-light-on-surface dark:text-dark-on-surface tabular-nums">
                          {pair.result ?? 'Pending'}
                        </span>
                      </div>

                      <div className="flex items-center justify-between gap-gutter-xs text-label-md font-body">
                        <span className="truncate text-light-on-surface dark:text-dark-on-surface">
                          ○ {white ? `${white.title ? `${white.title} ` : ''}${white.name}` : '—'}
                        </span>
                        <span className="font-mono text-label-sm text-light-on-surface-variant tabular-nums">
                          {white?.rating}
                        </span>
                      </div>
                      <div className="flex items-center justify-between gap-gutter-xs text-label-md font-body">
                        <span className="truncate text-light-on-surface dark:text-dark-on-surface">
                          ● {black ? `${black.title ? `${black.title} ` : ''}${black.name}` : 'BYE'}
                        </span>
                        <span className="font-mono text-label-sm text-light-on-surface-variant tabular-nums">
                          {black ? black.rating : ''}
                        </span>
                      </div>

                      {includesUser && pair.result === null && black && (
                        <button
                          type="button"
                          onClick={() => launchUserPairingMatch(activeTournament, pair)}
                          className="mt-1 w-full py-1.5 px-gutter-sm rounded bg-light-primary text-light-on-primary font-body text-label-md hover:bg-light-primary-container transition-colors"
                        >
                          Play Round {pair.round} Match
                        </button>
                      )}
                    </div>
                  );
                })}
              </div>

              {activeTournament.status === 'active' &&
                inspectRound === activeTournament.currentRound && (
                  <div className="flex flex-col gap-gutter-xs pt-gutter-sm border-t border-light-outline-variant dark:border-dark-outline-variant">
                    <button
                      type="button"
                      onClick={() => handleSimulateRoundAiGames(activeTournament)}
                      className="w-full py-gutter-xs px-gutter-md min-h-[40px] rounded border border-light-outline-variant dark:border-dark-outline-variant bg-light-surface-container-low dark:bg-dark-surface-container text-light-on-surface dark:text-dark-on-surface font-body text-label-lg hover:bg-light-surface-container transition-colors"
                    >
                      Simulate AI Boards (Round {activeTournament.currentRound})
                    </button>

                    <button
                      type="button"
                      disabled={!allCurrentRoundDone}
                      onClick={() => handleAdvanceRound(activeTournament)}
                      className="w-full py-gutter-xs px-gutter-md min-h-[40px] rounded bg-light-primary text-light-on-primary font-body text-label-lg hover:bg-light-primary-container disabled:opacity-40 transition-colors"
                    >
                      {activeTournament.currentRound >= activeTournament.totalRounds
                        ? 'Finalize Tournament & Crown Winner'
                        : `Pair Round ${activeTournament.currentRound + 1}`}
                    </button>
                  </div>
                )}

              {activeTournament.status === 'completed' && rankedPlayers[0] && (
                <div className="p-gutter-md rounded bg-light-surface-variant/60 dark:bg-dark-surface-variant/40 border border-light-primary dark:border-dark-primary">
                  <p className="font-body text-label-sm text-light-primary dark:text-dark-primary">
                    Tournament Champion
                  </p>
                  <p className="font-headline text-title-md text-light-on-surface dark:text-dark-on-surface">
                    {rankedPlayers[0].title ? `${rankedPlayers[0].title} ` : ''}
                    {rankedPlayers[0].name}
                  </p>
                  <p className="font-mono text-label-sm text-light-on-surface-variant dark:text-dark-on-surface-variant tabular-nums">
                    {activeTournament.format === 'arena'
                      ? `${rankedPlayers[0].arenaPoints} Arena pts`
                      : `${rankedPlayers[0].points.toFixed(1)} pts · BH ${rankedPlayers[0].buchholz.toFixed(1)}`}
                  </p>
                </div>
              )}
            </aside>
          </div>
        </>
      )}

      {/* Embedded Live Tournament Round Match Modal */}
      {activeMatch && (
        <div
          role="dialog"
          aria-modal="true"
          aria-label="Tournament match board"
          className="fixed inset-0 z-50 flex items-center justify-center bg-light-on-surface/50 backdrop-blur-[2px] p-gutter-md"
        >
          <div className="w-full max-w-[900px] rounded-md bg-light-surface-container-lowest dark:bg-dark-surface-container-low border border-light-outline-variant dark:border-dark-outline-variant shadow-2xl p-gutter-lg grid grid-cols-1 md:grid-cols-[minmax(0,1fr)_300px] gap-gutter-lg">
            <div className="flex flex-col gap-gutter-sm">
              <div className="flex items-center justify-between px-gutter-sm py-gutter-xs rounded bg-light-surface-container-low dark:bg-dark-surface-container border border-light-outline-variant dark:border-dark-outline-variant">
                <div className="flex items-center gap-gutter-sm">
                  <PlayerAvatar
                    src={activeMatch.opponent.avatar}
                    name={activeMatch.opponent.name}
                    pieceLogo={activeMatch.opponent.pieceLogo}
                    sizeClass="w-8 h-8"
                  />
                  <span className="font-headline text-label-lg text-light-on-surface dark:text-dark-on-surface">
                    {activeMatch.opponent.title ? `${activeMatch.opponent.title} ` : ''}
                    {activeMatch.opponent.name} ({activeMatch.opponent.rating})
                  </span>
                </div>
                <span
                  className={`font-mono text-title-md tabular-nums ${
                    isUrgentClock(activeMatch.userColor === 'w' ? blackMs : whiteMs)
                      ? 'text-light-error dark:text-dark-error font-bold'
                      : 'text-light-on-surface dark:text-dark-on-surface'
                  }`}
                >
                  {formatMatchClock(activeMatch.userColor === 'w' ? blackMs : whiteMs)}
                </span>
              </div>

              <Chessboard
                fen={matchFen}
                flipped={activeMatch.userColor === 'b'}
                interactive={!matchResultBanner && matchTurn === activeMatch.userColor}
                allowedColor={activeMatch.userColor}
                lastMove={matchLastMove}
                showCoordinates={settings.showCoordinates}
                showLegalMoves={settings.showLegalMoves}
                autoQueen={settings.autoQueen}
                onMove={handleTournamentBoardMove}
              />

              <div className="flex items-center justify-between px-gutter-sm py-gutter-xs rounded bg-light-surface-container-low dark:bg-dark-surface-container border border-light-primary dark:border-dark-primary">
                <div className="flex items-center gap-gutter-sm">
                  <PlayerAvatar src={AVATARS.elena} name="Elena Vance" sizeClass="w-8 h-8" />
                  <span className="font-headline text-label-lg text-light-on-surface dark:text-dark-on-surface">
                    Elena Vance ({userRating})
                  </span>
                </div>
                <span
                  className={`font-mono text-title-md tabular-nums font-bold ${
                    isUrgentClock(activeMatch.userColor === 'w' ? whiteMs : blackMs)
                      ? 'text-light-error dark:text-dark-error'
                      : 'text-light-primary dark:text-dark-primary'
                  }`}
                >
                  {formatMatchClock(activeMatch.userColor === 'w' ? whiteMs : blackMs)}
                </span>
              </div>
            </div>

            <div className="flex flex-col justify-between gap-gutter-md">
              <div className="flex flex-col gap-gutter-sm">
                <div>
                  <p className="font-body text-label-sm text-light-secondary dark:text-dark-secondary">
                    Tournament Round Match · {activeMatch.rated ? 'Rated' : 'Unrated'}
                  </p>
                  <h3 className="font-headline text-title-md text-light-on-surface dark:text-dark-on-surface">
                    vs {activeMatch.opponent.name}
                  </h3>
                </div>

                <div className="h-[220px] overflow-y-auto rounded border border-light-outline-variant dark:border-dark-outline-variant bg-light-surface-container-low dark:bg-dark-surface-container p-gutter-sm font-mono text-mono-md tabular-nums text-light-on-surface dark:text-dark-on-surface">
                  {matchMoves.length === 0 ? (
                    <span className="font-body text-light-on-surface-variant dark:text-dark-on-surface-variant">
                      {activeMatch.userColor === 'w'
                        ? 'Your move as White.'
                        : `${activeMatch.opponent.name} is opening...`}
                    </span>
                  ) : (
                    <div className="flex flex-wrap gap-x-2 gap-y-1">
                      {matchMoves.map((san, idx) => (
                        <span key={idx}>
                          {idx % 2 === 0 ? `${Math.floor(idx / 2) + 1}. ` : ''}
                          {san}
                        </span>
                      ))}
                    </div>
                  )}
                </div>

                {matchResultBanner && (
                  <div className="p-gutter-sm rounded bg-light-surface-variant dark:bg-dark-surface-variant border border-light-primary text-light-on-surface dark:text-dark-on-surface font-headline text-label-lg">
                    {matchResultBanner}
                  </div>
                )}
              </div>

              <div className="flex flex-col gap-gutter-xs">
                {!matchResultBanner ? (
                  <button
                    type="button"
                    onClick={() => {
                      const res = activeMatch.userColor === 'w' ? '0-1' : '1-0';
                      setMatchResultBanner(`${res} · Resigned`);
                      recordMatchOutcome(
                        activeMatch.tournamentId,
                        activeMatch.pairingId,
                        res,
                        'Resignation',
                        activeMatch.rated,
                        activeMatch.userColor,
                        activeMatch.opponent.rating
                      );
                    }}
                    className="w-full py-gutter-xs px-gutter-md min-h-[40px] rounded bg-light-error-container text-light-on-error-container font-body text-label-lg hover:bg-light-error hover:text-light-on-error transition-colors"
                  >
                    Resign Tournament Game
                  </button>
                ) : (
                  <button
                    type="button"
                    onClick={() => setActiveMatch(null)}
                    className="w-full py-gutter-xs px-gutter-md min-h-[40px] rounded bg-light-primary text-light-on-primary font-body text-label-lg hover:bg-light-primary-container transition-colors"
                  >
                    Return to Standings
                  </button>
                )}
              </div>
            </div>
          </div>
        </div>
      )}
    </div>
  );
};
