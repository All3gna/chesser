import React, { useEffect, useMemo, useState } from 'react';
import { Chess } from 'chess.js';
import {
  Area,
  AreaChart,
  ReferenceLine,
  ResponsiveContainer,
  Tooltip,
  XAxis,
  YAxis,
} from 'recharts';
import {
  analyzeMatchMoves,
  AnalyzedMove,
  MoveQuality,
  PastMatchRecord,
} from '../data/matchHistoryData';
import { AVATARS, OPPONENTS } from '../data/matchData';
import { playChessSound } from '../utils/sound';
import { Chessboard } from './Chessboard';
import { PlayerAvatar } from './PlayerAvatar';
import { AppSettings } from './SettingsModal';

interface MatchReplayModalProps {
  match: PastMatchRecord;
  settings: AppSettings;
  onClose: () => void;
}

export const QUALITY_STYLE: Record<
  MoveQuality,
  { symbol: string; label: string; textClass: string; bgClass: string }
> = {
  Brilliant: {
    symbol: '!!',
    label: 'Brilliant',
    textClass: 'text-cyan-700 dark:text-cyan-300',
    bgClass: 'bg-cyan-500/12 border-cyan-500/40',
  },
  Great: {
    symbol: '!',
    label: 'Great move',
    textClass: 'text-light-primary dark:text-dark-primary',
    bgClass: 'bg-light-primary/10 border-light-primary/35',
  },
  Best: {
    symbol: '★',
    label: 'Best move',
    textClass: 'text-success',
    bgClass: 'bg-success/10 border-success/35',
  },
  Excellent: {
    symbol: '✓',
    label: 'Excellent',
    textClass: 'text-emerald-700 dark:text-emerald-400',
    bgClass: 'bg-emerald-500/10 border-emerald-500/30',
  },
  Good: {
    symbol: '',
    label: 'Good move',
    textClass: 'text-light-on-surface-variant dark:text-dark-on-surface-variant',
    bgClass: 'bg-light-surface-container dark:bg-dark-surface-container border-light-outline-variant dark:border-dark-outline-variant',
  },
  Inaccuracy: {
    symbol: '?!',
    label: 'Inaccuracy',
    textClass: 'text-light-secondary dark:text-dark-secondary',
    bgClass: 'bg-light-secondary/10 border-light-secondary/35',
  },
  Mistake: {
    symbol: '?',
    label: 'Mistake',
    textClass: 'text-amber-700 dark:text-amber-400',
    bgClass: 'bg-amber-500/12 border-amber-500/40',
  },
  Miss: {
    symbol: '✕',
    label: 'Miss',
    textClass: 'text-orange-700 dark:text-orange-400',
    bgClass: 'bg-orange-500/12 border-orange-500/40',
  },
  Blunder: {
    symbol: '??',
    label: 'Blunder',
    textClass: 'text-light-error dark:text-dark-error',
    bgClass: 'bg-light-error/12 border-light-error/40',
  },
};

const QUALITY_ORDER: MoveQuality[] = [
  'Brilliant',
  'Great',
  'Best',
  'Excellent',
  'Good',
  'Inaccuracy',
  'Mistake',
  'Miss',
  'Blunder',
];

function formatEvalLabel(cp: number): string {
  if (Math.abs(cp) >= 90000) return cp > 0 ? '+M' : '-M';
  const pawns = cp / 100;
  return pawns > 0 ? `+${pawns.toFixed(1)}` : pawns.toFixed(1);
}

function evalToWhitePct(cp: number): number {
  if (cp >= 90000) return 98;
  if (cp <= -90000) return 2;
  const clamped = Math.max(-1000, Math.min(1000, cp));
  return Math.round(50 + 46 * Math.tanh(clamped / 450));
}

export const MatchReplayModal: React.FC<MatchReplayModalProps> = ({
  match,
  settings,
  onClose,
}) => {
  const analysis = useMemo(() => analyzeMatchMoves(match), [match]);
  const [ply, setPly] = useState<number>(0);
  const [flipped, setFlipped] = useState<boolean>(match.userColor === 'b');
  const [isPlaying, setIsPlaying] = useState<boolean>(false);
  const [previewBestLine, setPreviewBestLine] = useState<boolean>(false);

  const totalPlies = analysis.moves.length;
  const currentAnalyzed: AnalyzedMove | null =
    ply > 0 && analysis.moves[ply - 1] ? analysis.moves[ply - 1] : null;

  const isCurrentMistake = Boolean(
    currentAnalyzed &&
      (currentAnalyzed.quality === 'Inaccuracy' ||
        currentAnalyzed.quality === 'Mistake' ||
        currentAnalyzed.quality === 'Miss' ||
        currentAnalyzed.quality === 'Blunder')
  );

  const { displayFen, lastMove, hintSquares, displayEvalCp } = useMemo(() => {
    if (!currentAnalyzed) {
      return {
        displayFen: match.initialFen ?? new Chess().fen(),
        lastMove: null,
        hintSquares: [] as string[],
        displayEvalCp: 20,
      };
    }

    if (previewBestLine && isCurrentMistake) {
      try {
        const alt = new Chess(currentAnalyzed.fenBefore);
        const res = alt.move(currentAnalyzed.bestSan);
        if (res) {
          return {
            displayFen: alt.fen(),
            lastMove: { from: res.from, to: res.to },
            hintSquares: [res.from, res.to],
            displayEvalCp: currentAnalyzed.bestEvalCp,
          };
        }
      } catch {
        // Fallback to played move
      }
    }

    return {
      displayFen: currentAnalyzed.fenAfter,
      lastMove: { from: currentAnalyzed.from, to: currentAnalyzed.to },
      hintSquares: isCurrentMistake ? [currentAnalyzed.bestFrom, currentAnalyzed.bestTo] : [],
      displayEvalCp: currentAnalyzed.evalAfterCp,
    };
  }, [currentAnalyzed, match.initialFen, previewBestLine, isCurrentMistake]);

  useEffect(() => {
    if (!isPlaying) return;
    if (ply >= totalPlies) {
      setIsPlaying(false);
      return;
    }
    const timer = window.setTimeout(() => {
      const nextPly = ply + 1;
      setPreviewBestLine(false);
      setPly(nextPly);
      const nextMove = analysis.moves[nextPly - 1];
      if (nextMove) {
        playChessSound(nextMove.san.includes('x') ? 'capture' : 'move', settings.soundEnabled);
      }
    }, 950);
    return () => window.clearTimeout(timer);
  }, [isPlaying, ply, totalPlies, analysis.moves, settings.soundEnabled]);

  useEffect(() => {
    const onKeyDown = (e: KeyboardEvent) => {
      if (e.key === 'Escape') onClose();
      else if (e.key === 'ArrowLeft') {
        e.preventDefault();
        setIsPlaying(false);
        setPreviewBestLine(false);
        setPly((p) => Math.max(0, p - 1));
      } else if (e.key === 'ArrowRight') {
        e.preventDefault();
        setIsPlaying(false);
        setPreviewBestLine(false);
        setPly((p) => Math.min(totalPlies, p + 1));
      } else if (e.key === 'Home') {
        e.preventDefault();
        setIsPlaying(false);
        setPreviewBestLine(false);
        setPly(0);
      } else if (e.key === 'End') {
        e.preventDefault();
        setIsPlaying(false);
        setPreviewBestLine(false);
        setPly(totalPlies);
      }
    };
    window.addEventListener('keydown', onKeyDown);
    return () => window.removeEventListener('keydown', onKeyDown);
  }, [onClose, totalPlies]);

  const jumpToPly = (targetPly: number) => {
    setIsPlaying(false);
    setPreviewBestLine(false);
    const clamped = Math.max(0, Math.min(totalPlies, targetPly));
    setPly(clamped);
    if (clamped > 0) {
      const m = analysis.moves[clamped - 1];
      if (m) playChessSound(m.san.includes('x') ? 'capture' : 'move', settings.soundEnabled);
    }
  };

  const userIssuePlies = useMemo(
    () =>
      analysis.moves
        .filter(
          (m) =>
            m.color === match.userColor &&
            (m.quality === 'Inaccuracy' ||
              m.quality === 'Mistake' ||
              m.quality === 'Miss' ||
              m.quality === 'Blunder')
        )
        .map((m) => m.ply),
    [analysis.moves, match.userColor]
  );

  const handleJumpNextMistake = () => {
    if (userIssuePlies.length === 0) return;
    const nextIssue = userIssuePlies.find((p) => p > ply) ?? userIssuePlies[0];
    jumpToPly(nextIssue);
  };

  const evalChartData = useMemo(
    () =>
      analysis.moves.map((m) => ({
        ply: m.ply,
        label: `${m.moveNumber}${m.color === 'w' ? '.' : '...'} ${m.san}`,
        evalPawns: Math.max(-9, Math.min(9, Number((m.evalAfterCp / 100).toFixed(2)))),
        quality: m.quality,
      })),
    [analysis.moves]
  );

  const moveRows = useMemo(() => {
    const rows: Array<{
      moveNumber: number;
      white?: AnalyzedMove;
      black?: AnalyzedMove;
    }> = [];
    for (const m of analysis.moves) {
      const last = rows[rows.length - 1];
      if (m.color === 'w' || !last || last.black) {
        rows.push({
          moveNumber: m.moveNumber,
          white: m.color === 'w' ? m : undefined,
          black: m.color === 'b' ? m : undefined,
        });
      } else {
        last.black = m;
      }
    }
    return rows;
  }, [analysis.moves]);

  const whitePct = evalToWhitePct(displayEvalCp);
  const topPlayerIsBlack = !flipped;
  const topIsUser =
    (topPlayerIsBlack && match.userColor === 'b') ||
    (!topPlayerIsBlack && match.userColor === 'w');

  const whiteInfo =
    match.userColor === 'w'
      ? { name: 'Elena Vance', rating: match.ratingAfter }
      : { name: match.opponent, rating: match.opponentRating };
  const blackInfo =
    match.userColor === 'b'
      ? { name: 'Elena Vance', rating: match.ratingAfter }
      : { name: match.opponent, rating: match.opponentRating };

  const topPlayer = topPlayerIsBlack ? blackInfo : whiteInfo;
  const bottomPlayer = topPlayerIsBlack ? whiteInfo : blackInfo;
  const matchedOpponent = useMemo(
    () =>
      OPPONENTS.find(
        (o) =>
          match.opponent.toLowerCase().includes(o.name.toLowerCase()) ||
          o.name.toLowerCase() === match.opponent.toLowerCase()
      ),
    [match.opponent]
  );
  const isDark = settings.theme === 'dark';

  return (
    <div
      role="dialog"
      aria-modal="true"
      aria-label={`Game Review vs ${match.opponent}`}
      className="fixed inset-0 z-50 bg-light-on-surface/60 backdrop-blur-[2px] flex items-center justify-center p-gutter-sm md:p-gutter-md"
      onClick={(e) => {
        if (e.target === e.currentTarget) onClose();
      }}
    >
      <div className="w-full max-w-[1060px] max-h-[93vh] overflow-y-auto rounded-md bg-light-surface-container-lowest dark:bg-dark-surface-container-low border border-light-outline-variant dark:border-dark-outline-variant shadow-xl flex flex-col">
        {/* Modal Header */}
        <header className="px-gutter-lg py-gutter-md border-b border-light-outline-variant dark:border-dark-outline-variant flex flex-wrap items-center justify-between gap-gutter-md sticky top-0 z-10 bg-light-surface-container-lowest dark:bg-dark-surface-container-low">
          <div className="min-w-0">
            <div className="flex flex-wrap items-center gap-gutter-sm">
              <h2 className="font-headline text-title-lg text-light-on-surface dark:text-dark-on-surface truncate">
                Game Review: {whiteInfo.name} vs {blackInfo.name}
              </h2>
              <span
                className={`font-mono text-label-md font-bold tabular-nums ${
                  match.result === 'Win'
                    ? 'text-success'
                    : match.result === 'Loss'
                    ? 'text-light-error dark:text-dark-error'
                    : 'text-light-on-surface-variant dark:text-dark-on-surface-variant'
                }`}
              >
                {match.score} · {match.reason}
              </span>
            </div>
            <p className="font-body text-label-sm text-light-on-surface-variant dark:text-dark-on-surface-variant">
              {match.date} · {match.timeControl} · {match.opening}
            </p>
          </div>

          <button
            type="button"
            onClick={onClose}
            aria-label="Close match replay"
            className="inline-flex items-center justify-center w-9 h-9 rounded border border-light-outline-variant dark:border-dark-outline-variant text-light-on-surface-variant dark:text-dark-on-surface-variant hover:bg-light-surface-container-low dark:hover:bg-dark-surface-container transition-colors"
          >
            <span className="material-symbols-outlined text-[20px]" aria-hidden="true">
              close
            </span>
          </button>
        </header>

        {/* Chess.com-Style Accuracy & Aggregate Play-Quality Rating Strip */}
        <div className="px-gutter-lg py-gutter-sm bg-light-surface-container-low dark:bg-dark-surface-container border-b border-light-outline-variant dark:border-dark-outline-variant grid grid-cols-1 md:grid-cols-2 gap-gutter-md">
          <div className="flex items-center justify-between gap-gutter-md px-gutter-md py-2 rounded bg-light-surface-container-lowest dark:bg-dark-surface-container-low border border-light-outline-variant dark:border-dark-outline-variant">
            <div>
              <p className="font-body text-label-sm text-light-on-surface-variant dark:text-dark-on-surface-variant">
                White · {whiteInfo.name}
              </p>
              <p className="font-mono text-headline-md font-bold text-light-on-surface dark:text-dark-on-surface tabular-nums">
                {analysis.whiteAccuracy}% <span className="font-body text-label-sm font-normal">Accuracy</span>
              </p>
            </div>
            <div className="text-right">
              <p className="font-body text-label-sm text-light-on-surface-variant dark:text-dark-on-surface-variant">
                Live Game Rating
              </p>
              <p className="font-mono text-title-lg font-bold text-light-primary dark:text-dark-primary tabular-nums">
                {analysis.whiteEstimatedRating.toLocaleString()}
              </p>
            </div>
          </div>

          <div className="flex items-center justify-between gap-gutter-md px-gutter-md py-2 rounded bg-light-surface-container-lowest dark:bg-dark-surface-container-low border border-light-outline-variant dark:border-dark-outline-variant">
            <div>
              <p className="font-body text-label-sm text-light-on-surface-variant dark:text-dark-on-surface-variant">
                Black · {blackInfo.name}
              </p>
              <p className="font-mono text-headline-md font-bold text-light-on-surface dark:text-dark-on-surface tabular-nums">
                {analysis.blackAccuracy}% <span className="font-body text-label-sm font-normal">Accuracy</span>
              </p>
            </div>
            <div className="text-right">
              <p className="font-body text-label-sm text-light-on-surface-variant dark:text-dark-on-surface-variant">
                Live Game Rating
              </p>
              <p className="font-mono text-title-lg font-bold text-light-primary dark:text-dark-primary tabular-nums">
                {analysis.blackEstimatedRating.toLocaleString()}
              </p>
            </div>
          </div>
        </div>

        {/* Body Grid */}
        <div className="p-gutter-lg grid grid-cols-1 lg:grid-cols-[minmax(0,500px)_minmax(0,1fr)] gap-gutter-lg items-start">
          {/* Left Column: Board & Playback Controls */}
          <div className="flex flex-col gap-gutter-sm">
            <div className="flex items-center justify-between px-gutter-sm py-1.5 rounded bg-light-surface-container-low dark:bg-dark-surface-container border border-light-outline-variant dark:border-dark-outline-variant">
              <div className="flex items-center gap-gutter-xs min-w-0">
                {topIsUser ? (
                  <PlayerAvatar
                    src={AVATARS.elena}
                    name={topPlayer.name}
                    sizeClass="w-7 h-7"
                    roundedClass="rounded"
                    showOnline={false}
                  />
                ) : (
                  <PlayerAvatar
                    src={matchedOpponent?.avatar}
                    name={topPlayer.name}
                    pieceLogo={matchedOpponent?.pieceLogo}
                    sizeClass="w-7 h-7"
                    roundedClass="rounded"
                    showOnline={false}
                  />
                )}
                <span className="font-headline text-label-lg text-light-on-surface dark:text-dark-on-surface truncate">
                  {topPlayer.name}
                </span>
                <span className="font-mono text-label-sm text-light-on-surface-variant dark:text-dark-on-surface-variant tabular-nums">
                  ({topPlayer.rating.toLocaleString()})
                </span>
              </div>
              <span className="font-mono text-label-sm text-light-on-surface-variant dark:text-dark-on-surface-variant">
                {topPlayerIsBlack ? 'Black' : 'White'}
              </span>
            </div>

            <div className="flex items-stretch gap-gutter-xs">
              <div
                className="w-6 shrink-0 rounded overflow-hidden border border-light-outline-variant dark:border-dark-outline-variant flex flex-col justify-between bg-slate-800 relative select-none"
                title={`Engine evaluation: ${formatEvalLabel(displayEvalCp)}`}
              >
                <div
                  className="w-full transition-all duration-200"
                  style={{
                    height: flipped ? `${whitePct}%` : `${100 - whitePct}%`,
                    backgroundColor: flipped ? '#FFFFFF' : '#1E2430',
                  }}
                />
                <div
                  className="w-full transition-all duration-200 flex-1"
                  style={{
                    backgroundColor: flipped ? '#1E2430' : '#FFFFFF',
                  }}
                />
                <span className="absolute inset-x-0 top-1 text-center font-mono text-[9px] font-bold text-slate-300 mix-blend-difference tabular-nums">
                  {formatEvalLabel(displayEvalCp)}
                </span>
              </div>

              <div className="flex-1 min-w-0">
                <Chessboard
                  fen={displayFen}
                  flipped={flipped}
                  interactive={false}
                  lastMove={lastMove}
                  hintSquares={hintSquares}
                  showCoordinates={settings.showCoordinates}
                  showLegalMoves={false}
                  onMove={() => false}
                />
              </div>
            </div>

            <div className="flex items-center justify-between px-gutter-sm py-1.5 rounded bg-light-surface-container-low dark:bg-dark-surface-container border border-light-outline-variant dark:border-dark-outline-variant">
              <div className="flex items-center gap-gutter-xs min-w-0">
                {!topIsUser ? (
                  <PlayerAvatar
                    src={AVATARS.elena}
                    name={bottomPlayer.name}
                    sizeClass="w-7 h-7"
                    roundedClass="rounded"
                    showOnline={false}
                  />
                ) : (
                  <PlayerAvatar
                    src={matchedOpponent?.avatar}
                    name={bottomPlayer.name}
                    pieceLogo={matchedOpponent?.pieceLogo}
                    sizeClass="w-7 h-7"
                    roundedClass="rounded"
                    showOnline={false}
                  />
                )}
                <span className="font-headline text-label-lg text-light-on-surface dark:text-dark-on-surface truncate">
                  {bottomPlayer.name}
                </span>
                <span className="font-mono text-label-sm text-light-on-surface-variant dark:text-dark-on-surface-variant tabular-nums">
                  ({bottomPlayer.rating.toLocaleString()})
                </span>
              </div>
              <span className="font-mono text-label-sm text-light-on-surface-variant dark:text-dark-on-surface-variant">
                {topPlayerIsBlack ? 'White' : 'Black'}
              </span>
            </div>

            {/* Playback & Mistake Jump Controls */}
            <div className="flex flex-wrap items-center justify-between gap-gutter-xs pt-1">
              <div className="flex items-center gap-1">
                <button
                  type="button"
                  onClick={() => jumpToPly(0)}
                  disabled={ply === 0}
                  aria-label="First position"
                  className="inline-flex items-center justify-center w-9 h-9 rounded border border-light-outline-variant dark:border-dark-outline-variant bg-light-surface-container-low dark:bg-dark-surface-container text-light-on-surface dark:text-dark-on-surface disabled:opacity-40 hover:bg-light-surface-variant dark:hover:bg-dark-surface-variant transition-colors"
                >
                  <span className="material-symbols-outlined text-[18px]" aria-hidden="true">
                    first_page
                  </span>
                </button>
                <button
                  type="button"
                  onClick={() => jumpToPly(ply - 1)}
                  disabled={ply === 0}
                  aria-label="Previous move"
                  className="inline-flex items-center justify-center w-9 h-9 rounded border border-light-outline-variant dark:border-dark-outline-variant bg-light-surface-container-low dark:bg-dark-surface-container text-light-on-surface dark:text-dark-on-surface disabled:opacity-40 hover:bg-light-surface-variant dark:hover:bg-dark-surface-variant transition-colors"
                >
                  <span className="material-symbols-outlined text-[18px]" aria-hidden="true">
                    chevron_left
                  </span>
                </button>
                <button
                  type="button"
                  onClick={() => {
                    if (ply >= totalPlies) setPly(0);
                    setIsPlaying((p) => !p);
                  }}
                  aria-label={isPlaying ? 'Pause replay' : 'Auto-play match'}
                  className="inline-flex items-center justify-center w-9 h-9 rounded bg-light-primary text-light-on-primary hover:bg-light-primary-container transition-colors"
                >
                  <span className="material-symbols-outlined text-[18px]" aria-hidden="true">
                    {isPlaying ? 'pause' : 'play_arrow'}
                  </span>
                </button>
                <button
                  type="button"
                  onClick={() => jumpToPly(ply + 1)}
                  disabled={ply >= totalPlies}
                  aria-label="Next move"
                  className="inline-flex items-center justify-center w-9 h-9 rounded border border-light-outline-variant dark:border-dark-outline-variant bg-light-surface-container-low dark:bg-dark-surface-container text-light-on-surface dark:text-dark-on-surface disabled:opacity-40 hover:bg-light-surface-variant dark:hover:bg-dark-surface-variant transition-colors"
                >
                  <span className="material-symbols-outlined text-[18px]" aria-hidden="true">
                    chevron_right
                  </span>
                </button>
                <button
                  type="button"
                  onClick={() => jumpToPly(totalPlies)}
                  disabled={ply >= totalPlies}
                  aria-label="Final move"
                  className="inline-flex items-center justify-center w-9 h-9 rounded border border-light-outline-variant dark:border-dark-outline-variant bg-light-surface-container-low dark:bg-dark-surface-container text-light-on-surface dark:text-dark-on-surface disabled:opacity-40 hover:bg-light-surface-variant dark:hover:bg-dark-surface-variant transition-colors"
                >
                  <span className="material-symbols-outlined text-[18px]" aria-hidden="true">
                    last_page
                  </span>
                </button>
                <button
                  type="button"
                  onClick={() => setFlipped((f) => !f)}
                  aria-label="Flip replay board"
                  className="inline-flex items-center justify-center w-9 h-9 rounded border border-light-outline-variant dark:border-dark-outline-variant bg-light-surface-container-low dark:bg-dark-surface-container text-light-on-surface dark:text-dark-on-surface hover:bg-light-surface-variant dark:hover:bg-dark-surface-variant transition-colors"
                >
                  <span className="material-symbols-outlined text-[18px]" aria-hidden="true">
                    swap_vert
                  </span>
                </button>
              </div>

              <button
                type="button"
                onClick={handleJumpNextMistake}
                disabled={userIssuePlies.length === 0}
                className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded border border-light-outline-variant dark:border-dark-outline-variant bg-light-surface-container-low dark:bg-dark-surface-container font-headline text-label-md text-light-on-surface dark:text-dark-on-surface hover:bg-light-surface-variant dark:hover:bg-dark-surface-variant disabled:opacity-40 transition-colors"
              >
                <span className="material-symbols-outlined text-[16px] text-amber-600 dark:text-amber-400" aria-hidden="true">
                  troubleshoot
                </span>
                <span>
                  {userIssuePlies.length > 0
                    ? `Next Mistake (${userIssuePlies.length})`
                    : 'Clean Game'}
                </span>
              </button>
            </div>
          </div>

          {/* Right Column: Evaluation Chart, Classification Breakdown, Move List */}
          <div className="flex flex-col gap-gutter-sm">
            {/* Current Move Classification Banner */}
            {currentAnalyzed ? (
              <div
                className={`rounded border p-gutter-md flex flex-col gap-2 ${
                  QUALITY_STYLE[currentAnalyzed.quality].bgClass
                }`}
              >
                <div className="flex items-center justify-between gap-gutter-sm">
                  <div className="flex items-center gap-2">
                    <span className="font-mono text-title-md font-bold text-light-on-surface dark:text-dark-on-surface tabular-nums">
                      {currentAnalyzed.moveNumber}
                      {currentAnalyzed.color === 'w' ? '.' : '...'} {currentAnalyzed.san}
                      {QUALITY_STYLE[currentAnalyzed.quality].symbol}
                    </span>
                    <span
                      className={`font-headline text-label-md ${
                        QUALITY_STYLE[currentAnalyzed.quality].textClass
                      }`}
                    >
                      {QUALITY_STYLE[currentAnalyzed.quality].label}
                    </span>
                  </div>

                  <span className="font-mono text-label-md font-bold text-light-on-surface dark:text-dark-on-surface tabular-nums">
                    Eval {formatEvalLabel(displayEvalCp)}
                  </span>
                </div>

                <p className="font-body text-body-md text-light-on-surface dark:text-dark-on-surface">
                  {currentAnalyzed.commentary}
                </p>

                {isCurrentMistake && (
                  <div className="flex flex-wrap items-center justify-between gap-gutter-sm pt-1 border-t border-light-outline-variant/50 dark:border-dark-outline-variant/50">
                    <span className="font-mono text-label-sm text-light-on-surface-variant dark:text-dark-on-surface-variant">
                      Engine Best: <strong className="text-light-on-surface dark:text-dark-on-surface">{currentAnalyzed.bestSan}</strong> ({formatEvalLabel(currentAnalyzed.bestEvalCp)})
                    </span>
                    <button
                      type="button"
                      onClick={() => setPreviewBestLine((v) => !v)}
                      className={`px-2.5 py-1 rounded font-headline text-label-sm border transition-colors ${
                        previewBestLine
                          ? 'bg-light-primary text-light-on-primary border-light-primary'
                          : 'bg-light-surface-container-lowest dark:bg-dark-surface-container-low text-light-on-surface dark:text-dark-on-surface border-light-outline-variant dark:border-dark-outline-variant hover:bg-light-surface-variant dark:hover:bg-dark-surface-variant'
                      }`}
                    >
                      {previewBestLine ? 'Showing Best Move' : `Preview ${currentAnalyzed.bestSan}`}
                    </button>
                  </div>
                )}
              </div>
            ) : (
              <div className="rounded border border-light-outline-variant dark:border-dark-outline-variant bg-light-surface-container-low dark:bg-dark-surface-container p-gutter-md flex flex-col gap-1">
                <span className="font-headline text-label-lg text-light-on-surface dark:text-dark-on-surface">
                  Full Game Review · {totalPlies} Plies
                </span>
                <p className="font-body text-body-md text-light-on-surface-variant dark:text-dark-on-surface-variant">
                  Step through moves, inspect the advantage graph below, or jump directly to mistakes and misses.
                </p>
              </div>
            )}

            {/* Advantage Swing Graph */}
            {evalChartData.length > 1 && (
              <div className="rounded border border-light-outline-variant dark:border-dark-outline-variant bg-light-surface-container-low dark:bg-dark-surface-container px-gutter-sm py-2">
                <div className="flex items-center justify-between mb-1">
                  <span className="font-body text-label-sm text-light-on-surface-variant dark:text-dark-on-surface-variant">
                    Advantage Graph
                  </span>
                  <span className="font-mono text-[10px] text-light-on-surface-variant dark:text-dark-on-surface-variant">
                    Click chart to jump
                  </span>
                </div>
                <div className="w-full h-[84px]">
                  <ResponsiveContainer width="100%" height="100%">
                    <AreaChart
                      data={evalChartData}
                      onClick={(state) => {
                        const idx = state?.activeTooltipIndex;
                        if (typeof idx === 'number' && evalChartData[idx]) {
                          jumpToPly(evalChartData[idx].ply);
                        }
                      }}
                    >
                      <XAxis dataKey="ply" hide />
                      <YAxis domain={[-9, 9]} hide />
                      <ReferenceLine y={0} stroke={isDark ? '#8E90A0' : '#747686'} strokeOpacity={0.4} />
                      <Tooltip
                        content={({ active, payload }) => {
                          if (!active || !payload?.length) return null;
                          const pt = payload[0].payload as {
                            label: string;
                            evalPawns: number;
                            quality: MoveQuality;
                          };
                          return (
                            <div className="rounded border border-light-outline-variant dark:border-dark-outline-variant bg-light-surface-container-lowest dark:bg-dark-surface-container-high px-2 py-1 shadow text-label-sm font-mono tabular-nums">
                              <span>{pt.label}</span> ·{' '}
                              <strong>
                                {pt.evalPawns > 0 ? `+${pt.evalPawns}` : pt.evalPawns}
                              </strong>
                            </div>
                          );
                        }}
                      />
                      <Area
                        type="monotone"
                        dataKey="evalPawns"
                        stroke={isDark ? '#B7C4FF' : '#0037B0'}
                        strokeWidth={1.8}
                        fill={isDark ? '#B7C4FF' : '#0037B0'}
                        fillOpacity={0.18}
                        isAnimationActive={false}
                      />
                    </AreaChart>
                  </ResponsiveContainer>
                </div>
              </div>
            )}

            {/* 9-Category Chess.com-style Breakdown */}
            <div className="rounded border border-light-outline-variant dark:border-dark-outline-variant bg-light-surface-container-low dark:bg-dark-surface-container p-gutter-sm">
              <div className="grid grid-cols-[minmax(0,1fr)_48px_48px] text-label-sm font-body text-light-on-surface-variant dark:text-dark-on-surface-variant pb-1 mb-1 border-b border-light-outline-variant/60 dark:border-dark-outline-variant/60">
                <span>Move Classification</span>
                <span className="text-right">W</span>
                <span className="text-right">B</span>
              </div>
              <div className="grid grid-cols-1 sm:grid-cols-2 gap-x-gutter-md gap-y-0.5 font-mono text-[11px] tabular-nums">
                {QUALITY_ORDER.map((q) => {
                  const st = QUALITY_STYLE[q];
                  const wCount = analysis.counts.white[q];
                  const bCount = analysis.counts.black[q];
                  return (
                    <div
                      key={q}
                      className="grid grid-cols-[minmax(0,1fr)_32px_32px] items-center py-0.5"
                    >
                      <span className={`font-body font-medium ${st.textClass}`}>
                        {st.symbol ? `${st.symbol} ` : ''}
                        {q}
                      </span>
                      <span className="text-right text-light-on-surface dark:text-dark-on-surface font-semibold">
                        {wCount}
                      </span>
                      <span className="text-right text-light-on-surface dark:text-dark-on-surface font-semibold">
                        {bCount}
                      </span>
                    </div>
                  );
                })}
              </div>
            </div>

            {/* Move-by-Move Notation Table */}
            <div className="rounded border border-light-outline-variant dark:border-dark-outline-variant overflow-hidden">
              <div className="max-h-[215px] overflow-y-auto">
                <table className="w-full text-left border-collapse font-mono text-mono-md tabular-nums">
                  <thead className="sticky top-0 bg-light-surface-container dark:bg-dark-surface-container text-light-on-surface-variant dark:text-dark-on-surface-variant font-body text-label-sm border-b border-light-outline-variant dark:border-dark-outline-variant">
                    <tr>
                      <th className="py-1.5 px-gutter-sm w-10">#</th>
                      <th className="py-1.5 px-gutter-sm">White</th>
                      <th className="py-1.5 px-gutter-sm">Black</th>
                    </tr>
                  </thead>
                  <tbody>
                    {moveRows.map((row, idx) => (
                      <tr
                        key={row.moveNumber}
                        className={
                          idx % 2 === 0
                            ? 'bg-light-surface-container-lowest dark:bg-dark-surface-container-lowest'
                            : 'bg-light-surface-container-low dark:bg-dark-surface-container-low'
                        }
                      >
                        <td className="py-1 px-gutter-sm text-light-on-surface-variant dark:text-dark-on-surface-variant">
                          {row.moveNumber}.
                        </td>
                        <td className="py-0.5 px-1">
                          {row.white && (
                            <button
                              type="button"
                              onClick={() => jumpToPly(row.white!.ply)}
                              className={`w-full text-left px-2 py-1 rounded flex items-center justify-between gap-1 transition-colors ${
                                ply === row.white.ply
                                  ? 'bg-light-primary text-light-on-primary font-bold'
                                  : 'hover:bg-light-surface-variant dark:hover:bg-dark-surface-variant text-light-on-surface dark:text-dark-on-surface'
                              }`}
                            >
                              <span>
                                {row.white.san}
                                <span
                                  className={
                                    ply === row.white.ply
                                      ? 'text-light-on-primary/90 ml-0.5'
                                      : `${QUALITY_STYLE[row.white.quality].textClass} ml-0.5`
                                  }
                                >
                                  {QUALITY_STYLE[row.white.quality].symbol}
                                </span>
                              </span>
                              <span
                                className={`text-[10px] ${
                                  ply === row.white.ply
                                    ? 'text-light-on-primary/80'
                                    : 'text-light-on-surface-variant dark:text-dark-on-surface-variant'
                                }`}
                              >
                                {formatEvalLabel(row.white.evalAfterCp)}
                              </span>
                            </button>
                          )}
                        </td>
                        <td className="py-0.5 px-1">
                          {row.black && (
                            <button
                              type="button"
                              onClick={() => jumpToPly(row.black!.ply)}
                              className={`w-full text-left px-2 py-1 rounded flex items-center justify-between gap-1 transition-colors ${
                                ply === row.black.ply
                                  ? 'bg-light-primary text-light-on-primary font-bold'
                                  : 'hover:bg-light-surface-variant dark:hover:bg-dark-surface-variant text-light-on-surface dark:text-dark-on-surface'
                              }`}
                            >
                              <span>
                                {row.black.san}
                                <span
                                  className={
                                    ply === row.black.ply
                                      ? 'text-light-on-primary/90 ml-0.5'
                                      : `${QUALITY_STYLE[row.black.quality].textClass} ml-0.5`
                                  }
                                >
                                  {QUALITY_STYLE[row.black.quality].symbol}
                                </span>
                              </span>
                              <span
                                className={`text-[10px] ${
                                  ply === row.black.ply
                                    ? 'text-light-on-primary/80'
                                    : 'text-light-on-surface-variant dark:text-dark-on-surface-variant'
                                }`}
                              >
                                {formatEvalLabel(row.black.evalAfterCp)}
                              </span>
                            </button>
                          )}
                        </td>
                      </tr>
                    ))}
                  </tbody>
                </table>
              </div>
            </div>
          </div>
        </div>
      </div>
    </div>
  );
};
