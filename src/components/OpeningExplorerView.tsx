import React, { useEffect, useMemo, useState } from 'react';
import { Chess, PieceSymbol, Square } from 'chess.js';
import {
  fetchLichessOpeningStats,
  LichessTopGame,
  loadReplicatedOpeningDb,
  normalizeOpeningFen,
  OPENING_DATABASE,
  OPENING_PRESETS,
  OpeningPreset,
  ReplicatedOpeningEntry,
  saveReplicatedOpeningEntry,
} from '../data/openingDatabase';
import { playChessSound } from '../utils/sound';
import { Chessboard } from './Chessboard';
import { AppSettings } from './SettingsModal';

interface OpeningExplorerViewProps {
  settings: AppSettings;
  onPracticePosition: (fen: string, title: string, eco: string) => void;
}

type FamilyFilter = 'All' | '1. e4' | '1. d4' | 'Flank';
type DbSourceMode = 'local' | 'lichess-masters' | 'lichess-community';

const FAMILY_FILTERS: FamilyFilter[] = ['All', '1. e4', '1. d4', 'Flank'];

interface DerivedBoardState {
  fen: string;
  turn: 'w' | 'b';
  lastMove: { from: string; to: string } | null;
  moveNumberPrefix: string;
}

function deriveStateAtPly(moves: string[], ply: number): DerivedBoardState {
  const chess = new Chess();
  let lastMove: { from: string; to: string } | null = null;
  const boundedPly = Math.max(0, Math.min(ply, moves.length));

  for (let i = 0; i < boundedPly; i++) {
    const res = chess.move(moves[i]);
    if (res) {
      lastMove = { from: res.from, to: res.to };
    }
  }

  const turn = chess.turn();
  const fullMove = Math.floor(boundedPly / 2) + 1;
  const moveNumberPrefix = turn === 'w' ? `${fullMove}.` : `${fullMove}...`;

  return {
    fen: chess.fen(),
    turn,
    lastMove,
    moveNumberPrefix,
  };
}

export const OpeningExplorerView: React.FC<OpeningExplorerViewProps> = ({
  settings,
  onPracticePosition,
}) => {
  const [moveLine, setMoveLine] = useState<string[]>([]);
  const [ply, setPly] = useState<number>(0);
  const [flipped, setFlipped] = useState<boolean>(false);
  const [familyFilter, setFamilyFilter] = useState<FamilyFilter>('All');
  const [searchQuery, setSearchQuery] = useState<string>('');
  const [dbSource, setDbSource] = useState<DbSourceMode>('lichess-masters');
  const [replicatedDb, setReplicatedDb] = useState<Record<string, ReplicatedOpeningEntry>>(() =>
    loadReplicatedOpeningDb()
  );
  const [liveLoading, setLiveLoading] = useState<boolean>(false);
  const [liveError, setLiveError] = useState<string | null>(null);
  const [liveTopGames, setLiveTopGames] = useState<LichessTopGame[]>([]);

  const { fen, turn, lastMove, moveNumberPrefix } = useMemo(
    () => deriveStateAtPly(moveLine, ply),
    [moveLine, ply]
  );

  const normalizedFen = useMemo(() => normalizeOpeningFen(fen), [fen]);
  const cacheKey = `${dbSource}:${normalizedFen}`;

  // Fetch live from Lichess open-source API and replicate into local DB when online
  useEffect(() => {
    if (dbSource === 'local') {
      setLiveError(null);
      setLiveTopGames([]);
      setLiveLoading(false);
      return;
    }

    const cached = replicatedDb[cacheKey];
    if (cached) {
      setLiveTopGames(cached.topGames);
    }

    let cancelled = false;
    setLiveLoading(true);
    setLiveError(null);

    const apiMode = dbSource === 'lichess-masters' ? 'masters' : 'lichess';
    fetchLichessOpeningStats(fen, apiMode)
      .then((entry) => {
        if (cancelled) return;
        const nextDb = saveReplicatedOpeningEntry(cacheKey, entry);
        setReplicatedDb(nextDb);
        setLiveTopGames(entry.topGames);
        setLiveLoading(false);
      })
      .catch(() => {
        if (cancelled) return;
        setLiveLoading(false);
        if (!replicatedDb[cacheKey]) {
          setLiveError('Lichess API unavailable — showing local chessall3gna database.');
        }
      });

    return () => {
      cancelled = true;
    };
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [fen, cacheKey, dbSource]);

  const activeReplicated = dbSource !== 'local' ? replicatedDb[cacheKey] ?? null : null;
  const builtinNode = OPENING_DATABASE[normalizedFen] ?? null;
  const currentNode = activeReplicated?.node ?? builtinNode;

  const replicatedCount = Object.keys(replicatedDb).length;

  const fallbackMeta = useMemo(() => {
    if (currentNode) {
      return {
        eco: currentNode.eco,
        name: currentNode.name,
        summary: currentNode.summary,
      };
    }
    const chess = new Chess();
    let best = {
      eco: 'A00',
      name: 'Custom Sideline',
      summary: 'Continuation beyond the indexed grandmaster book.',
    };
    const startNode = OPENING_DATABASE[normalizeOpeningFen(chess.fen())];
    if (startNode) {
      best = { eco: startNode.eco, name: startNode.name, summary: best.summary };
    }
    const boundedPly = Math.min(ply, moveLine.length);
    for (let i = 0; i < boundedPly; i++) {
      chess.move(moveLine[i]);
      const match = OPENING_DATABASE[normalizeOpeningFen(chess.fen())];
      if (match) {
        best = {
          eco: match.eco,
          name: `${match.name} (Sideline)`,
          summary: 'Continuation beyond the indexed grandmaster book.',
        };
      }
    }
    return best;
  }, [currentNode, moveLine, ply]);

  const filteredPresets = useMemo(() => {
    const q = searchQuery.trim().toLowerCase();
    return OPENING_PRESETS.filter((preset) => {
      if (familyFilter !== 'All' && preset.family !== familyFilter) return false;
      if (!q) return true;
      return (
        preset.name.toLowerCase().includes(q) ||
        preset.eco.toLowerCase().includes(q) ||
        preset.line.join(' ').toLowerCase().includes(q)
      );
    });
  }, [familyFilter, searchQuery]);

  const triggerMoveSound = (chessAfter: Chess, captured: boolean, flags: string) => {
    if (chessAfter.inCheck()) {
      playChessSound('check', settings.soundEnabled);
    } else if (flags.includes('k') || flags.includes('q')) {
      playChessSound('castle', settings.soundEnabled);
    } else if (captured) {
      playChessSound('capture', settings.soundEnabled);
    } else {
      playChessSound('move', settings.soundEnabled);
    }
  };

  const handlePlaySan = (san: string) => {
    const baseMoves = moveLine.slice(0, ply);
    const chess = new Chess();
    for (const m of baseMoves) {
      chess.move(m);
    }
    const result = chess.move(san);
    if (!result) return;

    triggerMoveSound(chess, Boolean(result.captured), result.flags);
    const nextLine = [...baseMoves, result.san];
    setMoveLine(nextLine);
    setPly(nextLine.length);
  };

  const handleBoardMove = (from: Square, to: Square, promotion?: PieceSymbol): boolean => {
    const baseMoves = moveLine.slice(0, ply);
    const chess = new Chess();
    for (const m of baseMoves) {
      chess.move(m);
    }
    try {
      const result = chess.move({ from, to, promotion: promotion ?? 'q' });
      if (!result) return false;
      triggerMoveSound(chess, Boolean(result.captured), result.flags);
      const nextLine = [...baseMoves, result.san];
      setMoveLine(nextLine);
      setPly(nextLine.length);
      return true;
    } catch {
      return false;
    }
  };

  const handleSelectPreset = (preset: OpeningPreset) => {
    setMoveLine([...preset.line]);
    setPly(preset.line.length);
    setFlipped(preset.family === '1. d4' && preset.id === 'kings-indian');
    playChessSound('move', settings.soundEnabled);
  };

  const handleReset = () => {
    setMoveLine([]);
    setPly(0);
  };

  const activePresetId = useMemo(() => {
    const currentPrefix = moveLine.slice(0, ply).join(' ');
    if (!currentPrefix) return null;
    const match = OPENING_PRESETS.find((p) => p.line.join(' ') === currentPrefix);
    return match?.id ?? null;
  }, [moveLine, ply]);

  const movePairs = useMemo(() => {
    const pairs: Array<{
      moveNumber: number;
      white?: { san: string; plyIndex: number };
      black?: { san: string; plyIndex: number };
    }> = [];
    for (let i = 0; i < moveLine.length; i += 2) {
      pairs.push({
        moveNumber: Math.floor(i / 2) + 1,
        white: { san: moveLine[i], plyIndex: i + 1 },
        black: moveLine[i + 1] ? { san: moveLine[i + 1], plyIndex: i + 2 } : undefined,
      });
    }
    return pairs;
  }, [moveLine]);

  return (
    <div className="w-full max-w-[1100px] grid grid-cols-1 lg:grid-cols-[minmax(0,540px)_minmax(0,1fr)] gap-gutter-lg items-start">
      {/* Left Column: Board, Controls, and Move Trail */}
      <section className="flex flex-col gap-gutter-sm w-full">
        <div className="flex items-center justify-between gap-gutter-md px-gutter-md py-gutter-sm rounded-md bg-light-surface-container-lowest dark:bg-dark-surface-container-low border border-light-outline-variant dark:border-dark-outline-variant">
          <div className="min-w-0">
            <h1 className="font-headline text-title-md text-light-on-surface dark:text-dark-on-surface truncate">
              {fallbackMeta.name}
            </h1>
            <p className="font-body text-label-sm text-light-on-surface-variant dark:text-dark-on-surface-variant">
              ECO {fallbackMeta.eco} · {turn === 'w' ? 'White to move' : 'Black to move'}
              {currentNode ? ` · ${currentNode.totalGames.toLocaleString()} games` : ''}
            </p>
          </div>
          <button
            type="button"
            onClick={() => onPracticePosition(fen, fallbackMeta.name, fallbackMeta.eco)}
            className="shrink-0 inline-flex items-center gap-1.5 px-gutter-sm py-1.5 rounded bg-light-primary dark:bg-dark-primary text-light-on-primary dark:text-dark-on-primary font-headline text-label-md hover:opacity-95 transition-opacity"
          >
            <span className="material-symbols-outlined text-[16px]" aria-hidden="true">
              swords
            </span>
            <span>Practice</span>
          </button>
        </div>

        <Chessboard
          fen={fen}
          flipped={flipped}
          interactive
          allowedColor="both"
          lastMove={lastMove}
          showCoordinates={settings.showCoordinates}
          showLegalMoves={settings.showLegalMoves}
          autoQueen={settings.autoQueen}
          onMove={handleBoardMove}
        />

        {/* Board Controls */}
        <div className="flex flex-wrap items-center justify-between gap-gutter-xs px-gutter-sm py-gutter-xs rounded-md bg-light-surface-container-lowest dark:bg-dark-surface-container-low border border-light-outline-variant dark:border-dark-outline-variant">
          <div className="flex items-center gap-1">
            <button
              type="button"
              onClick={handleReset}
              disabled={ply === 0 && moveLine.length === 0}
              aria-label="Reset to starting position"
              className="inline-flex items-center gap-1 px-2.5 py-1.5 rounded font-body text-label-md text-light-on-surface-variant dark:text-dark-on-surface-variant hover:bg-light-surface-container-low dark:hover:bg-dark-surface-container disabled:opacity-40 transition-colors"
            >
              <span className="material-symbols-outlined text-[18px]" aria-hidden="true">
                first_page
              </span>
              <span>Start</span>
            </button>
            <button
              type="button"
              onClick={() => setPly((p) => Math.max(0, p - 1))}
              disabled={ply === 0}
              aria-label="Step back one move"
              className="inline-flex items-center gap-1 px-2.5 py-1.5 rounded font-body text-label-md text-light-on-surface-variant dark:text-dark-on-surface-variant hover:bg-light-surface-container-low dark:hover:bg-dark-surface-container disabled:opacity-40 transition-colors"
            >
              <span className="material-symbols-outlined text-[18px]" aria-hidden="true">
                chevron_left
              </span>
              <span>Back</span>
            </button>
            <button
              type="button"
              onClick={() => setPly((p) => Math.min(moveLine.length, p + 1))}
              disabled={ply >= moveLine.length}
              aria-label="Step forward one move"
              className="inline-flex items-center gap-1 px-2.5 py-1.5 rounded font-body text-label-md text-light-on-surface-variant dark:text-dark-on-surface-variant hover:bg-light-surface-container-low dark:hover:bg-dark-surface-container disabled:opacity-40 transition-colors"
            >
              <span>Forward</span>
              <span className="material-symbols-outlined text-[18px]" aria-hidden="true">
                chevron_right
              </span>
            </button>
          </div>

          <button
            type="button"
            onClick={() => setFlipped((f) => !f)}
            aria-label="Flip board orientation"
            className="inline-flex items-center gap-1 px-2.5 py-1.5 rounded font-body text-label-md text-light-on-surface-variant dark:text-dark-on-surface-variant hover:bg-light-surface-container-low dark:hover:bg-dark-surface-container transition-colors"
          >
            <span className="material-symbols-outlined text-[18px]" aria-hidden="true">
              swap_vert
            </span>
            <span>Flip</span>
          </button>
        </div>

        {/* Clickable Move Breadcrumb Trail */}
        <div className="px-gutter-md py-gutter-sm rounded-md bg-light-surface-container-lowest dark:bg-dark-surface-container-low border border-light-outline-variant dark:border-dark-outline-variant">
          <div className="flex items-center justify-between mb-1">
            <span className="font-body text-label-sm text-light-on-surface-variant dark:text-dark-on-surface-variant">
              Current Line
            </span>
            <span className="font-mono text-label-sm text-light-on-surface-variant dark:text-dark-on-surface-variant tabular-nums">
              Ply {ply}/{moveLine.length}
            </span>
          </div>
          {moveLine.length === 0 ? (
            <p className="font-body text-body-md text-light-on-surface-variant dark:text-dark-on-surface-variant">
              Starting position. Play a move on the board or select a move from the database.
            </p>
          ) : (
            <div className="flex flex-wrap items-center gap-x-2 gap-y-1 font-mono text-mono-md">
              {movePairs.map((pair) => (
                <span key={pair.moveNumber} className="inline-flex items-center gap-1">
                  <span className="text-light-on-surface-variant dark:text-dark-on-surface-variant tabular-nums">
                    {pair.moveNumber}.
                  </span>
                  {pair.white && (
                    <button
                      type="button"
                      onClick={() => setPly(pair.white!.plyIndex)}
                      className={`px-1.5 py-0.5 rounded transition-colors tabular-nums ${
                        ply === pair.white.plyIndex
                          ? 'bg-light-primary text-light-on-primary dark:bg-dark-primary dark:text-dark-on-primary font-bold'
                          : 'text-light-on-surface dark:text-dark-on-surface hover:bg-light-surface-container dark:hover:bg-dark-surface-container'
                      }`}
                    >
                      {pair.white.san}
                    </button>
                  )}
                  {pair.black && (
                    <button
                      type="button"
                      onClick={() => setPly(pair.black!.plyIndex)}
                      className={`px-1.5 py-0.5 rounded transition-colors tabular-nums ${
                        ply === pair.black.plyIndex
                          ? 'bg-light-primary text-light-on-primary dark:bg-dark-primary dark:text-dark-on-primary font-bold'
                          : 'text-light-on-surface dark:text-dark-on-surface hover:bg-light-surface-container dark:hover:bg-dark-surface-container'
                      }`}
                    >
                      {pair.black.san}
                    </button>
                  )}
                </span>
              ))}
            </div>
          )}
        </div>
      </section>

      {/* Right Column: Grandmaster + Lichess Open-Source Database & Common Openings */}
      <aside className="flex flex-col gap-gutter-md w-full">
        {/* Database Move Statistics Panel */}
        <div className="rounded-md bg-light-surface-container-lowest dark:bg-dark-surface-container-low border border-light-outline-variant dark:border-dark-outline-variant p-gutter-md flex flex-col gap-gutter-sm">
          <div className="flex flex-wrap items-center justify-between gap-gutter-xs">
            <div>
              <h2 className="font-headline text-title-md text-light-on-surface dark:text-dark-on-surface">
                Opening Database Explorer
              </h2>
              <p className="font-body text-label-sm text-light-on-surface-variant dark:text-dark-on-surface-variant">
                {replicatedCount} Lichess positions synced to your local chessall3gna DB
              </p>
            </div>
            {liveLoading && (
              <span className="font-mono text-label-sm text-light-primary dark:text-dark-primary">
                Syncing...
              </span>
            )}
          </div>

          {/* Database Source Selector */}
          <div
            role="tablist"
            aria-label="Database source"
            className="grid grid-cols-3 gap-1 p-1 rounded bg-light-surface-container dark:bg-dark-surface-container border border-light-outline-variant dark:border-dark-outline-variant"
          >
            {(
              [
                { id: 'lichess-masters', label: 'Lichess Masters' },
                { id: 'lichess-community', label: 'Lichess 2000+' },
                { id: 'local', label: 'Offline Book' },
              ] as const
            ).map((src) => {
              const active = dbSource === src.id;
              return (
                <button
                  key={src.id}
                  type="button"
                  role="tab"
                  aria-selected={active}
                  onClick={() => setDbSource(src.id)}
                  className={`px-2 py-1 rounded-sm font-body text-label-md transition-colors whitespace-nowrap ${
                    active
                      ? 'bg-light-surface-container-lowest dark:bg-dark-surface-container-high text-light-on-surface dark:text-dark-on-surface font-semibold shadow-sm'
                      : 'text-light-on-surface-variant dark:text-dark-on-surface-variant hover:text-light-on-surface dark:hover:text-dark-on-surface'
                  }`}
                >
                  {src.label}
                </button>
              );
            })}
          </div>

          <p className="font-body text-body-md text-light-on-surface-variant dark:text-dark-on-surface-variant">
            {fallbackMeta.summary}
          </p>

          {liveError && (
            <p className="font-body text-label-sm text-light-secondary dark:text-dark-secondary">
              {liveError}
            </p>
          )}

          {/* Win / Draw / Black Legend */}
          <div className="flex items-center justify-between pt-1 pb-1.5 border-b border-light-outline-variant dark:border-dark-outline-variant text-label-sm font-body text-light-on-surface-variant dark:text-dark-on-surface-variant">
            <span>Candidate Move</span>
            <div className="flex items-center gap-3">
              <span className="inline-flex items-center gap-1">
                <span className="w-2.5 h-2.5 rounded-xs bg-light-surface-container-lowest border border-light-outline-variant inline-block" />
                White
              </span>
              <span className="inline-flex items-center gap-1">
                <span className="w-2.5 h-2.5 rounded-xs bg-slate-400 dark:bg-slate-500 inline-block" />
                Draw
              </span>
              <span className="inline-flex items-center gap-1">
                <span className="w-2.5 h-2.5 rounded-xs bg-slate-800 dark:bg-slate-950 border border-dark-outline-variant inline-block" />
                Black
              </span>
            </div>
          </div>

          {currentNode && currentNode.moves.length > 0 ? (
            <div className="flex flex-col divide-y divide-light-outline-variant/60 dark:divide-dark-outline-variant/60 max-h-[290px] overflow-y-auto pr-0.5">
              {currentNode.moves.map((move) => {
                const sharePct =
                  currentNode.totalGames > 0
                    ? Math.max(1, Math.round((move.games / currentNode.totalGames) * 100))
                    : 0;
                return (
                  <button
                    key={move.san}
                    type="button"
                    onClick={() => handlePlaySan(move.san)}
                    className="w-full py-2 px-2 -mx-2 rounded hover:bg-light-surface-container-low dark:hover:bg-dark-surface-container text-left transition-colors grid grid-cols-[minmax(0,1fr)_165px] sm:grid-cols-[minmax(0,1fr)_200px] items-center gap-gutter-sm"
                  >
                    <div className="min-w-0">
                      <div className="flex items-baseline gap-2">
                        <span className="font-mono text-title-md text-light-primary dark:text-dark-primary font-semibold tabular-nums">
                          {moveNumberPrefix} {move.san}
                        </span>
                        {move.note && (
                          <span className="font-body text-label-sm text-light-on-surface-variant dark:text-dark-on-surface-variant truncate">
                            {move.note}
                          </span>
                        )}
                      </div>
                      <p className="font-mono text-label-sm text-light-on-surface-variant dark:text-dark-on-surface-variant tabular-nums mt-0.5">
                        {move.games.toLocaleString()} games ({sharePct}%) · Avg {move.avgRating}
                      </p>
                    </div>

                    <div className="flex flex-col gap-1">
                      <div
                        className="w-full h-3 rounded-sm overflow-hidden flex border border-light-outline-variant dark:border-dark-outline-variant"
                        role="img"
                        aria-label={`White ${move.whiteWinPct}%, Draw ${move.drawPct}%, Black ${move.blackWinPct}%`}
                      >
                        <div className="h-full bg-white" style={{ width: `${move.whiteWinPct}%` }} />
                        <div className="h-full bg-slate-400 dark:bg-slate-500" style={{ width: `${move.drawPct}%` }} />
                        <div className="h-full bg-slate-800 dark:bg-slate-950" style={{ width: `${move.blackWinPct}%` }} />
                      </div>
                      <div className="flex items-center justify-between font-mono text-[11px] leading-none text-light-on-surface-variant dark:text-dark-on-surface-variant tabular-nums">
                        <span>{move.whiteWinPct}%</span>
                        <span>{move.drawPct}%</span>
                        <span>{move.blackWinPct}%</span>
                      </div>
                    </div>
                  </button>
                );
              })}
            </div>
          ) : (
            <div className="py-gutter-md px-gutter-sm rounded bg-light-surface-container-low dark:bg-dark-surface-container flex flex-col gap-gutter-sm">
              <p className="font-body text-body-md text-light-on-surface dark:text-dark-on-surface">
                No games indexed for this sideline.
              </p>
              <div className="flex items-center gap-gutter-sm">
                <button
                  type="button"
                  onClick={() => setPly((p) => Math.max(0, p - 1))}
                  className="px-3 py-1.5 rounded bg-light-surface-container-lowest dark:bg-dark-surface-container-low border border-light-outline-variant dark:border-dark-outline-variant font-headline text-label-md text-light-on-surface dark:text-dark-on-surface hover:bg-light-surface-variant dark:hover:bg-dark-surface-variant transition-colors"
                >
                  Step back
                </button>
                <button
                  type="button"
                  onClick={handleReset}
                  className="px-3 py-1.5 rounded bg-light-primary dark:bg-dark-primary text-light-on-primary dark:text-dark-on-primary font-headline text-label-md hover:opacity-95 transition-opacity"
                >
                  Reset to start
                </button>
              </div>
            </div>
          )}

          {/* Top Lichess Reference Games for this Position */}
          {liveTopGames.length > 0 && (
            <div className="pt-gutter-xs border-t border-light-outline-variant dark:border-dark-outline-variant flex flex-col gap-1">
              <span className="font-body text-label-sm text-light-on-surface-variant dark:text-dark-on-surface-variant">
                Lichess Reference Games
              </span>
              {liveTopGames.map((g) => (
                <div
                  key={g.id}
                  className="flex items-center justify-between gap-2 text-label-sm font-body text-light-on-surface dark:text-dark-on-surface"
                >
                  <span className="truncate">
                    {g.white.name} ({g.white.rating}) vs {g.black.name} ({g.black.rating})
                  </span>
                  <span className="font-mono text-light-on-surface-variant dark:text-dark-on-surface-variant shrink-0 tabular-nums">
                    {g.winner === 'white' ? '1–0' : g.winner === 'black' ? '0–1' : '½–½'}
                    {g.year ? ` · ${g.year}` : ''}
                  </span>
                </div>
              ))}
            </div>
          )}
        </div>

        {/* Common Openings Browser */}
        <div className="rounded-md bg-light-surface-container-lowest dark:bg-dark-surface-container-low border border-light-outline-variant dark:border-dark-outline-variant p-gutter-md flex flex-col gap-gutter-sm">
          <div className="flex flex-wrap items-center justify-between gap-gutter-sm">
            <h2 className="font-headline text-title-md text-light-on-surface dark:text-dark-on-surface">
              Common Openings
            </h2>
            <div className="flex items-center gap-1" role="tablist" aria-label="Filter openings by family">
              {FAMILY_FILTERS.map((family) => {
                const selected = familyFilter === family;
                return (
                  <button
                    key={family}
                    type="button"
                    role="tab"
                    aria-selected={selected}
                    onClick={() => setFamilyFilter(family)}
                    className={`px-2.5 py-1 rounded font-body text-label-md transition-colors ${
                      selected
                        ? 'bg-light-primary text-light-on-primary dark:bg-dark-primary dark:text-dark-on-primary'
                        : 'bg-light-surface-container-low dark:bg-dark-surface-container text-light-on-surface-variant dark:text-dark-on-surface-variant hover:text-light-on-surface dark:hover:text-dark-on-surface'
                    }`}
                  >
                    {family}
                  </button>
                );
              })}
            </div>
          </div>

          <div className="relative">
            <span
              className="material-symbols-outlined text-[18px] text-light-on-surface-variant dark:text-dark-on-surface-variant absolute left-2.5 top-1/2 -translate-y-1/2 pointer-events-none"
              aria-hidden="true"
            >
              search
            </span>
            <input
              type="search"
              value={searchQuery}
              onChange={(e) => setSearchQuery(e.target.value)}
              placeholder="Search by name, ECO (e.g. B90), or moves..."
              aria-label="Search openings"
              className="w-full pl-8 pr-3 py-1.5 rounded bg-light-surface-container-low dark:bg-dark-surface-container border border-light-outline-variant dark:border-dark-outline-variant font-body text-body-md text-light-on-surface dark:text-dark-on-surface placeholder:text-light-on-surface-variant/70 focus:outline-none focus:ring-2 focus:ring-light-primary"
            />
          </div>

          <div className="flex flex-col gap-2 max-h-[280px] overflow-y-auto pr-0.5">
            {filteredPresets.length === 0 ? (
              <p className="font-body text-body-md text-light-on-surface-variant dark:text-dark-on-surface-variant py-gutter-sm">
                No openings match "{searchQuery}".
              </p>
            ) : (
              filteredPresets.map((preset) => {
                const isActive = activePresetId === preset.id;
                return (
                  <button
                    key={preset.id}
                    type="button"
                    onClick={() => handleSelectPreset(preset)}
                    className={`w-full p-gutter-sm rounded border text-left transition-colors flex flex-col gap-1.5 ${
                      isActive
                        ? 'bg-light-surface-variant dark:bg-dark-surface-variant border-light-primary dark:border-dark-primary'
                        : 'bg-light-surface-container-low dark:bg-dark-surface-container border-light-outline-variant dark:border-dark-outline-variant hover:border-light-primary/60 dark:hover:border-dark-primary/60'
                    }`}
                  >
                    <div className="flex items-baseline justify-between gap-gutter-sm">
                      <span className="font-headline text-label-lg text-light-on-surface dark:text-dark-on-surface">
                        {preset.name}
                      </span>
                      <span className="font-mono text-label-sm text-light-primary dark:text-dark-primary shrink-0 tabular-nums">
                        {preset.eco} · {preset.games.toLocaleString()}
                      </span>
                    </div>
                    <p className="font-body text-label-sm text-light-on-surface-variant dark:text-dark-on-surface-variant">
                      {preset.description}
                    </p>
                    <div className="flex items-center justify-between gap-gutter-sm pt-0.5">
                      <span className="font-mono text-[11px] text-light-on-surface-variant dark:text-dark-on-surface-variant truncate">
                        {preset.line.join(' ')}
                      </span>
                      <div className="flex items-center gap-2 shrink-0">
                        <div
                          className="w-20 h-2 rounded-xs overflow-hidden flex border border-light-outline-variant dark:border-dark-outline-variant"
                          aria-hidden="true"
                        >
                          <div className="h-full bg-white" style={{ width: `${preset.whiteWinPct}%` }} />
                          <div className="h-full bg-slate-400 dark:bg-slate-500" style={{ width: `${preset.drawPct}%` }} />
                          <div className="h-full bg-slate-800 dark:bg-slate-950" style={{ width: `${preset.blackWinPct}%` }} />
                        </div>
                        <span className="font-mono text-[11px] text-light-on-surface-variant dark:text-dark-on-surface-variant tabular-nums">
                          {preset.whiteWinPct}/{preset.drawPct}/{preset.blackWinPct}
                        </span>
                      </div>
                    </div>
                  </button>
                );
              })
            )}
          </div>
        </div>
      </aside>
    </div>
  );
};
