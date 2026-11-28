import React, { useEffect, useMemo, useState } from 'react';
import { Chess, PieceSymbol, Square } from 'chess.js';
import {
  Area,
  AreaChart,
  ReferenceLine,
  ResponsiveContainer,
  Tooltip,
  XAxis,
  YAxis,
} from 'recharts';
import { isAll3gnaBot, MASTER_BROADCASTS, OPPONENTS } from '../data/matchData';
import {
  analyzeMatchMoves,
  MoveQuality,
  parseMovesForReview,
  PastMatchRecord,
} from '../data/matchHistoryData';
import { analyzeTopLines, evaluateBoardCp } from '../engine/chessBot';
import { playChessSound } from '../utils/sound';
import { Chessboard } from './Chessboard';
import { QUALITY_STYLE } from './MatchReplayModal';
import { AppSettings } from './SettingsModal';

interface AnalysisViewProps {
  settings: AppSettings;
  reviewGameOverride?: { moves: string[]; label: string } | null;
  onConsumeReviewOverride?: () => void;
}

const ANALYSIS_ENGINES = OPPONENTS.filter(
  (o) => o.category === 'best_engines' || o.category === 'beta_engines'
);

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

export const AnalysisView: React.FC<AnalysisViewProps> = ({
  settings,
  reviewGameOverride,
  onConsumeReviewOverride,
}) => {
  const [mode, setMode] = useState<'live' | 'review'>('live');
  const [fenHistory, setFenHistory] = useState<string[]>([new Chess().fen()]);
  const [moveSanList, setMoveSanList] = useState<string[]>([]);
  const [lastMove, setLastMove] = useState<{ from: string; to: string } | null>(null);
  const [flipped, setFlipped] = useState(false);
  const [selectedEngineId, setSelectedEngineId] = useState(
    ANALYSIS_ENGINES.find((e) => e.id === 'all3gna')?.id ?? ANALYSIS_ENGINES[0].id
  );
  const [fenInput, setFenInput] = useState('');
  const [fenError, setFenError] = useState('');

  // Game Review state
  const [pgnInput, setPgnInput] = useState<string>(MASTER_BROADCASTS[0].moves.join(' '));
  const [pgnError, setPgnError] = useState<string>('');
  const [reviewMoves, setReviewMoves] = useState<string[]>(MASTER_BROADCASTS[0].moves);
  const [reviewLabel, setReviewLabel] = useState<string>(MASTER_BROADCASTS[0].event);
  const [reviewPly, setReviewPly] = useState<number>(0);

  useEffect(() => {
    if (reviewGameOverride && reviewGameOverride.moves.length > 0) {
      setPgnInput(reviewGameOverride.moves.join(' '));
      setReviewMoves(reviewGameOverride.moves);
      setReviewLabel(reviewGameOverride.label);
      setReviewPly(1);
      setPgnError('');
      setMode('review');
      onConsumeReviewOverride?.();
    }
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [reviewGameOverride]);

  const currentFen = fenHistory[fenHistory.length - 1];
  const selectedEngine =
    ANALYSIS_ENGINES.find((e) => e.id === selectedEngineId) ?? ANALYSIS_ENGINES[0];

  const { evalCp, topLines } = useMemo(() => {
    const chess = new Chess(currentFen);
    const cp = evaluateBoardCp(chess, selectedEngine.engineStyle);
    const lines = analyzeTopLines(currentFen, 2, 3, selectedEngine.engineStyle);
    return { evalCp: cp, topLines: lines };
  }, [currentFen, selectedEngine]);

  const reviewSummary = useMemo(() => {
    const synthetic: PastMatchRecord = {
      id: 'review-custom',
      date: 'Today',
      opponent: reviewLabel,
      opponentRating: 2200,
      userColor: 'w',
      result: 'Win',
      score: '1–0',
      reason: 'Analyzed Game',
      timeControl: 'Classical',
      rated: false,
      ratingAfter: 2000,
      ratingDelta: 0,
      opening: reviewLabel,
      moves: reviewMoves,
    };
    return analyzeMatchMoves(synthetic);
  }, [reviewMoves, reviewLabel]);

  const activeReviewMove =
    reviewPly > 0 && reviewSummary.moves[reviewPly - 1]
      ? reviewSummary.moves[reviewPly - 1]
      : null;

  const displayedBoardFen =
    mode === 'review'
      ? activeReviewMove
        ? activeReviewMove.fenAfter
        : new Chess().fen()
      : currentFen;

  const displayedLastMove =
    mode === 'review'
      ? activeReviewMove
        ? { from: activeReviewMove.from, to: activeReviewMove.to }
        : null
      : lastMove;

  const displayedHintSquares = useMemo(() => {
    if (mode !== 'review' || !activeReviewMove) return [];
    if (
      activeReviewMove.quality === 'Inaccuracy' ||
      activeReviewMove.quality === 'Mistake' ||
      activeReviewMove.quality === 'Miss' ||
      activeReviewMove.quality === 'Blunder'
    ) {
      return [activeReviewMove.bestFrom, activeReviewMove.bestTo];
    }
    return [];
  }, [mode, activeReviewMove]);

  const activeEvalCp =
    mode === 'review'
      ? activeReviewMove
        ? activeReviewMove.evalAfterCp
        : 20
      : evalCp;

  const formatEval = (cp: number) => {
    if (Math.abs(cp) >= 90000) return cp > 0 ? '+M' : '-M';
    const pawns = cp / 100;
    return `${pawns >= 0 ? '+' : ''}${pawns.toFixed(2)}`;
  };

  const whitePercent = useMemo(() => {
    if (Math.abs(activeEvalCp) >= 90000) return activeEvalCp > 0 ? 96 : 4;
    const clamped = Math.max(-800, Math.min(800, activeEvalCp));
    return Math.round(50 + (clamped / 800) * 45);
  }, [activeEvalCp]);

  const evalChartData = useMemo(
    () =>
      reviewSummary.moves.map((m) => ({
        ply: m.ply,
        label: `${m.moveNumber}${m.color === 'w' ? '.' : '...'} ${m.san}`,
        evalPawns: Math.max(-9, Math.min(9, Number((m.evalAfterCp / 100).toFixed(2)))),
      })),
    [reviewSummary.moves]
  );

  const handleMove = (from: Square, to: Square, promotion?: PieceSymbol): boolean => {
    if (mode !== 'live') return false;
    const chess = new Chess(currentFen);
    try {
      const res = chess.move({ from, to, promotion });
      if (!res) return false;
      setFenHistory((prev) => [...prev, chess.fen()]);
      setMoveSanList((prev) => [...prev, res.san]);
      setLastMove({ from: res.from, to: res.to });
      playChessSound(res.captured ? 'capture' : 'move', settings.soundEnabled);
      return true;
    } catch {
      return false;
    }
  };

  const handleLoadFen = (e: React.FormEvent) => {
    e.preventDefault();
    try {
      const validated = new Chess(fenInput.trim());
      setFenHistory([validated.fen()]);
      setMoveSanList([]);
      setLastMove(null);
      setFenError('');
    } catch {
      setFenError('Invalid FEN string.');
    }
  };

  const handleRunGameReview = (e: React.FormEvent) => {
    e.preventDefault();
    const parsed = parseMovesForReview(pgnInput);
    if (parsed.error) {
      setPgnError(parsed.error);
      return;
    }
    setPgnError('');
    setReviewMoves(parsed.moves);
    setReviewLabel(`Custom Review (${parsed.moves.length} plies)`);
    setReviewPly(0);
  };

  const isDark = settings.theme === 'dark';

  return (
    <div className="w-full max-w-[1100px] grid grid-cols-1 lg:grid-cols-[28px_minmax(0,540px)_minmax(0,1fr)] gap-gutter-md items-start">
      {/* Evaluation Bar */}
      <div
        aria-label={`Position evaluation ${formatEval(activeEvalCp)}`}
        className={`hidden lg:flex flex-col h-[540px] w-7 rounded overflow-hidden border border-light-outline-variant dark:border-dark-outline-variant ${
          flipped ? 'bg-[#2D3133]' : 'bg-light-surface-container-lowest'
        }`}
      >
        <div
          className={`w-full transition-all duration-200 ${
            flipped ? 'bg-light-surface-container-lowest' : 'bg-[#2D3133]'
          }`}
          style={{ height: `${flipped ? whitePercent : 100 - whitePercent}%` }}
        />
        <div
          className={`flex-1 w-full ${
            flipped ? 'bg-[#2D3133]' : 'bg-light-surface-container-lowest'
          }`}
        />
      </div>

      {/* Board */}
      <section className="flex flex-col gap-gutter-sm w-full">
        <div className="flex flex-wrap items-center justify-between gap-gutter-sm px-gutter-md py-gutter-sm rounded-md bg-light-surface-container-lowest dark:bg-dark-surface-container-low border border-light-outline-variant dark:border-dark-outline-variant">
          <div>
            <span className="font-headline text-title-md text-light-on-surface dark:text-dark-on-surface">
              Analysis Studio
            </span>
            <p className="font-body text-label-sm text-light-on-surface-variant dark:text-dark-on-surface-variant">
              {mode === 'live' ? (
                <>
                  Engine:{' '}
                  <span className={isAll3gnaBot(selectedEngine.id) ? 'font-all3gna text-light-primary dark:text-dark-primary' : ''}>
                    {selectedEngine.name}
                  </span>{' '}
                  ({selectedEngine.rating})
                </>
              ) : (
                `Game Review · ${reviewLabel}`
              )}
            </p>
          </div>

          <div className="flex items-center gap-gutter-sm">
            <div
              role="tablist"
              aria-label="Analysis mode"
              className="flex items-center gap-1 p-1 rounded bg-light-surface-container dark:bg-dark-surface-container border border-light-outline-variant dark:border-dark-outline-variant"
            >
              <button
                type="button"
                role="tab"
                aria-selected={mode === 'live'}
                onClick={() => setMode('live')}
                className={`px-2.5 py-1 rounded-sm font-body text-label-md transition-colors ${
                  mode === 'live'
                    ? 'bg-light-surface-container-lowest dark:bg-dark-surface-container-high text-light-on-surface dark:text-dark-on-surface font-semibold shadow-sm'
                    : 'text-light-on-surface-variant dark:text-dark-on-surface-variant'
                }`}
              >
                Live Board
              </button>
              <button
                type="button"
                role="tab"
                aria-selected={mode === 'review'}
                onClick={() => setMode('review')}
                className={`px-2.5 py-1 rounded-sm font-body text-label-md transition-colors ${
                  mode === 'review'
                    ? 'bg-light-surface-container-lowest dark:bg-dark-surface-container-high text-light-on-surface dark:text-dark-on-surface font-semibold shadow-sm'
                    : 'text-light-on-surface-variant dark:text-dark-on-surface-variant'
                }`}
              >
                Game Review
              </button>
            </div>
            <span className="font-mono text-title-md font-bold text-light-primary dark:text-dark-primary tabular-nums">
              {formatEval(activeEvalCp)}
            </span>
          </div>
        </div>

        <Chessboard
          fen={displayedBoardFen}
          flipped={flipped}
          interactive={mode === 'live'}
          allowedColor="both"
          lastMove={displayedLastMove}
          hintSquares={displayedHintSquares}
          showCoordinates={settings.showCoordinates}
          showLegalMoves={mode === 'live' && settings.showLegalMoves}
          autoQueen={settings.autoQueen}
          onMove={handleMove}
        />

        {mode === 'review' && (
          <div className="flex items-center justify-between gap-gutter-xs px-gutter-sm py-1.5 rounded-md bg-light-surface-container-lowest dark:bg-dark-surface-container-low border border-light-outline-variant dark:border-dark-outline-variant">
            <div className="flex items-center gap-1">
              <button
                type="button"
                onClick={() => setReviewPly(0)}
                disabled={reviewPly === 0}
                aria-label="Start position"
                className="p-1.5 rounded border border-light-outline-variant dark:border-dark-outline-variant disabled:opacity-40"
              >
                <span className="material-symbols-outlined text-[18px]" aria-hidden="true">
                  first_page
                </span>
              </button>
              <button
                type="button"
                onClick={() => setReviewPly((p) => Math.max(0, p - 1))}
                disabled={reviewPly === 0}
                aria-label="Previous move"
                className="p-1.5 rounded border border-light-outline-variant dark:border-dark-outline-variant disabled:opacity-40"
              >
                <span className="material-symbols-outlined text-[18px]" aria-hidden="true">
                  chevron_left
                </span>
              </button>
              <button
                type="button"
                onClick={() => setReviewPly((p) => Math.min(reviewSummary.moves.length, p + 1))}
                disabled={reviewPly >= reviewSummary.moves.length}
                aria-label="Next move"
                className="p-1.5 rounded border border-light-outline-variant dark:border-dark-outline-variant disabled:opacity-40"
              >
                <span className="material-symbols-outlined text-[18px]" aria-hidden="true">
                  chevron_right
                </span>
              </button>
              <button
                type="button"
                onClick={() => setReviewPly(reviewSummary.moves.length)}
                disabled={reviewPly >= reviewSummary.moves.length}
                aria-label="Last move"
                className="p-1.5 rounded border border-light-outline-variant dark:border-dark-outline-variant disabled:opacity-40"
              >
                <span className="material-symbols-outlined text-[18px]" aria-hidden="true">
                  last_page
                </span>
              </button>
            </div>
            <button
              type="button"
              onClick={() => setFlipped((f) => !f)}
              className="inline-flex items-center gap-1 px-2.5 py-1 rounded border border-light-outline-variant dark:border-dark-outline-variant font-body text-label-md"
            >
              <span className="material-symbols-outlined text-[16px]" aria-hidden="true">
                swap_vert
              </span>
              <span>Flip</span>
            </button>
          </div>
        )}
      </section>

      {/* Inspector */}
      <aside className="rounded-md bg-light-surface-container-lowest dark:bg-dark-surface-container-low border border-light-outline-variant dark:border-dark-outline-variant p-gutter-md flex flex-col gap-gutter-md">
        {mode === 'live' ? (
          <>
            <div>
              <label
                htmlFor="analysis-engine-select"
                className="block font-body text-label-md text-light-on-surface-variant dark:text-dark-on-surface-variant mb-gutter-xs"
              >
                Evaluation Engine
              </label>
              <select
                id="analysis-engine-select"
                value={selectedEngineId}
                onChange={(e) => setSelectedEngineId(e.target.value)}
                className="w-full rounded border border-light-outline-variant dark:border-dark-outline-variant bg-light-surface-container-low dark:bg-dark-surface-container px-gutter-sm py-gutter-xs font-body text-body-md text-light-on-surface dark:text-dark-on-surface"
              >
                {ANALYSIS_ENGINES.map((eng) => (
                  <option key={eng.id} value={eng.id}>
                    {eng.name} ({eng.rating})
                  </option>
                ))}
              </select>
            </div>

            {/* Top Candidate Lines */}
            <div className="flex flex-col gap-gutter-xs">
              <p className="font-body text-label-md text-light-on-surface-variant dark:text-dark-on-surface-variant">
                Top Engine Lines
              </p>
              {topLines.map((line, idx) => (
                <div
                  key={idx}
                  className="flex items-center justify-between gap-gutter-sm px-gutter-sm py-gutter-xs rounded bg-light-surface-container-low dark:bg-dark-surface-container border border-light-outline-variant dark:border-dark-outline-variant font-mono text-mono-md tabular-nums"
                >
                  <span className="truncate text-light-on-surface dark:text-dark-on-surface">
                    {idx + 1}. {line.continuation.join(' ')}
                  </span>
                  <span className="font-bold text-light-primary dark:text-dark-primary shrink-0">
                    {formatEval(line.evalCp)}
                  </span>
                </div>
              ))}
            </div>

            {/* Move Sequence */}
            <div className="h-[130px] overflow-y-auto rounded border border-light-outline-variant dark:border-dark-outline-variant bg-light-surface-container-low dark:bg-dark-surface-container p-gutter-sm font-mono text-mono-md tabular-nums text-light-on-surface dark:text-dark-on-surface">
              {moveSanList.length === 0 ? (
                <span className="font-body text-light-on-surface-variant dark:text-dark-on-surface-variant">
                  Play moves for either side to inspect lines, or switch to Game Review to analyze a full PGN.
                </span>
              ) : (
                <div className="flex flex-wrap gap-x-2 gap-y-1">
                  {moveSanList.map((san, idx) => (
                    <span key={idx}>
                      {idx % 2 === 0 ? `${Math.floor(idx / 2) + 1}. ` : ''}
                      {san}
                    </span>
                  ))}
                </div>
              )}
            </div>

            <div className="grid grid-cols-3 gap-gutter-xs">
              <button
                type="button"
                disabled={fenHistory.length <= 1}
                onClick={() => {
                  setFenHistory((h) => h.slice(0, -1));
                  setMoveSanList((m) => m.slice(0, -1));
                  setLastMove(null);
                }}
                className="py-gutter-xs px-2 rounded border border-light-outline-variant dark:border-dark-outline-variant text-light-on-surface dark:text-dark-on-surface font-body text-label-md disabled:opacity-40"
              >
                Undo
              </button>
              <button
                type="button"
                onClick={() => setFlipped((f) => !f)}
                className="py-gutter-xs px-2 rounded border border-light-outline-variant dark:border-dark-outline-variant text-light-on-surface dark:text-dark-on-surface font-body text-label-md"
              >
                Flip
              </button>
              <button
                type="button"
                onClick={() => {
                  setFenHistory([new Chess().fen()]);
                  setMoveSanList([]);
                  setLastMove(null);
                }}
                className="py-gutter-xs px-2 rounded border border-light-outline-variant dark:border-dark-outline-variant text-light-on-surface dark:text-dark-on-surface font-body text-label-md"
              >
                Reset
              </button>
            </div>

            {moveSanList.length > 0 && (
              <button
                type="button"
                onClick={() => {
                  setPgnInput(moveSanList.join(' '));
                  setReviewMoves(moveSanList);
                  setReviewLabel('Live Board Game');
                  setReviewPly(moveSanList.length);
                  setMode('review');
                }}
                className="w-full py-2 px-3 rounded bg-light-primary text-light-on-primary font-headline text-label-md hover:bg-light-primary-container transition-colors"
              >
                Run Full Game Review on Current Moves
              </button>
            )}

            <form onSubmit={handleLoadFen} className="flex flex-col gap-gutter-xs">
              <div className="flex items-center gap-gutter-xs">
                <input
                  type="text"
                  value={fenInput}
                  onChange={(e) => setFenInput(e.target.value)}
                  placeholder="Paste FEN..."
                  aria-label="FEN string"
                  className="flex-1 min-w-0 rounded border border-light-outline-variant dark:border-dark-outline-variant bg-light-surface-container-lowest dark:bg-dark-surface-container px-gutter-sm py-1.5 font-mono text-label-sm text-light-on-surface dark:text-dark-on-surface"
                />
                <button
                  type="submit"
                  className="px-3 py-1.5 rounded bg-light-primary text-light-on-primary font-body text-label-md"
                >
                  Load
                </button>
              </div>
              {fenError && (
                <p className="font-body text-label-sm text-light-error dark:text-dark-error">
                  {fenError}
                </p>
              )}
            </form>
          </>
        ) : (
          /* Game Review (Chess.com-style) Panel */
          <div className="flex flex-col gap-gutter-sm">
            {/* Accuracy & Live Performance Rating */}
            <div className="grid grid-cols-2 gap-gutter-xs">
              <div className="rounded border border-light-outline-variant dark:border-dark-outline-variant bg-light-surface-container-low dark:bg-dark-surface-container p-2.5">
                <p className="font-body text-label-sm text-light-on-surface-variant dark:text-dark-on-surface-variant">
                  White Accuracy
                </p>
                <p className="font-mono text-title-lg font-bold text-light-on-surface dark:text-dark-on-surface tabular-nums">
                  {reviewSummary.whiteAccuracy}%
                </p>
                <p className="font-mono text-label-sm text-light-primary dark:text-dark-primary tabular-nums">
                  Est. Rating {reviewSummary.whiteEstimatedRating}
                </p>
              </div>
              <div className="rounded border border-light-outline-variant dark:border-dark-outline-variant bg-light-surface-container-low dark:bg-dark-surface-container p-2.5">
                <p className="font-body text-label-sm text-light-on-surface-variant dark:text-dark-on-surface-variant">
                  Black Accuracy
                </p>
                <p className="font-mono text-title-lg font-bold text-light-on-surface dark:text-dark-on-surface tabular-nums">
                  {reviewSummary.blackAccuracy}%
                </p>
                <p className="font-mono text-label-sm text-light-primary dark:text-dark-primary tabular-nums">
                  Est. Rating {reviewSummary.blackEstimatedRating}
                </p>
              </div>
            </div>

            {/* Active Move Annotation */}
            {activeReviewMove && (
              <div
                className={`rounded border p-2.5 ${
                  QUALITY_STYLE[activeReviewMove.quality].bgClass
                }`}
              >
                <div className="flex items-center justify-between">
                  <span className="font-mono text-label-lg font-bold text-light-on-surface dark:text-dark-on-surface tabular-nums">
                    {activeReviewMove.moveNumber}
                    {activeReviewMove.color === 'w' ? '.' : '...'} {activeReviewMove.san}{' '}
                    <span className={QUALITY_STYLE[activeReviewMove.quality].textClass}>
                      {QUALITY_STYLE[activeReviewMove.quality].label}
                    </span>
                  </span>
                  <span className="font-mono text-label-sm font-bold tabular-nums">
                    {formatEval(activeReviewMove.evalAfterCp)}
                  </span>
                </div>
                <p className="font-body text-label-md text-light-on-surface dark:text-dark-on-surface mt-1">
                  {activeReviewMove.commentary}
                </p>
              </div>
            )}

            {/* Advantage Chart */}
            {evalChartData.length > 1 && (
              <div className="rounded border border-light-outline-variant dark:border-dark-outline-variant bg-light-surface-container-low dark:bg-dark-surface-container px-2 py-1.5 h-[76px]">
                <ResponsiveContainer width="100%" height="100%">
                  <AreaChart
                    data={evalChartData}
                    onClick={(state) => {
                      const idx = state?.activeTooltipIndex;
                      if (typeof idx === 'number' && evalChartData[idx]) {
                        setReviewPly(evalChartData[idx].ply);
                      }
                    }}
                  >
                    <XAxis dataKey="ply" hide />
                    <YAxis domain={[-9, 9]} hide />
                    <ReferenceLine y={0} stroke={isDark ? '#8E90A0' : '#747686'} strokeOpacity={0.4} />
                    <Tooltip
                      content={({ active, payload }) => {
                        if (!active || !payload?.length) return null;
                        const pt = payload[0].payload as { label: string; evalPawns: number };
                        return (
                          <div className="rounded border border-light-outline-variant bg-light-surface-container-lowest dark:bg-dark-surface-container-high px-2 py-0.5 font-mono text-label-sm">
                            {pt.label}: {pt.evalPawns > 0 ? `+${pt.evalPawns}` : pt.evalPawns}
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
            )}

            {/* 9-Category Breakdown */}
            <div className="rounded border border-light-outline-variant dark:border-dark-outline-variant bg-light-surface-container-low dark:bg-dark-surface-container p-2.5">
              <div className="grid grid-cols-1 sm:grid-cols-2 gap-x-gutter-md gap-y-0.5 font-mono text-[11px] tabular-nums">
                {QUALITY_ORDER.map((q) => {
                  const st = QUALITY_STYLE[q];
                  return (
                    <div key={q} className="grid grid-cols-[minmax(0,1fr)_28px_28px] items-center">
                      <span className={`font-body font-medium ${st.textClass}`}>
                        {st.symbol ? `${st.symbol} ` : ''}
                        {q}
                      </span>
                      <span className="text-right font-semibold">{reviewSummary.counts.white[q]}</span>
                      <span className="text-right font-semibold">{reviewSummary.counts.black[q]}</span>
                    </div>
                  );
                })}
              </div>
            </div>

            {/* Clickable Move List */}
            <div className="max-h-[140px] overflow-y-auto rounded border border-light-outline-variant dark:border-dark-outline-variant bg-light-surface-container-low dark:bg-dark-surface-container p-2 flex flex-wrap gap-1 font-mono text-label-sm tabular-nums">
              {reviewSummary.moves.map((m) => (
                <button
                  key={m.ply}
                  type="button"
                  onClick={() => setReviewPly(m.ply)}
                  className={`px-1.5 py-0.5 rounded transition-colors ${
                    reviewPly === m.ply
                      ? 'bg-light-primary text-light-on-primary font-bold'
                      : 'hover:bg-light-surface-variant dark:hover:bg-dark-surface-variant'
                  }`}
                >
                  {m.color === 'w' ? `${m.moveNumber}.` : ''}
                  {m.san}
                  <span className={reviewPly === m.ply ? 'ml-0.5' : `${QUALITY_STYLE[m.quality].textClass} ml-0.5`}>
                    {QUALITY_STYLE[m.quality].symbol}
                  </span>
                </button>
              ))}
            </div>

            {/* PGN Input + Presets */}
            <form onSubmit={handleRunGameReview} className="flex flex-col gap-1.5">
              <div className="flex items-center justify-between gap-2">
                <span className="font-body text-label-sm text-light-on-surface-variant dark:text-dark-on-surface-variant">
                  Paste PGN or SAN Moves
                </span>
                <div className="flex items-center gap-2">
                  {MASTER_BROADCASTS.map((b) => (
                    <button
                      key={b.id}
                      type="button"
                      onClick={() => {
                        setPgnInput(b.moves.join(' '));
                        setReviewMoves(b.moves);
                        setReviewLabel(b.event);
                        setReviewPly(0);
                        setPgnError('');
                      }}
                      className="font-body text-label-sm text-light-primary dark:text-dark-primary hover:underline"
                    >
                      {b.id === 'opera-1858' ? 'Opera Game' : 'Immortal Game'}
                    </button>
                  ))}
                </div>
              </div>
              <textarea
                rows={2}
                value={pgnInput}
                onChange={(e) => setPgnInput(e.target.value)}
                placeholder="1. e4 e5 2. Nf3 Nc6..."
                aria-label="PGN or move sequence for review"
                className="w-full rounded border border-light-outline-variant dark:border-dark-outline-variant bg-light-surface-container-lowest dark:bg-dark-surface-container p-2 font-mono text-label-sm text-light-on-surface dark:text-dark-on-surface"
              />
              {pgnError && (
                <p className="font-body text-label-sm text-light-error dark:text-dark-error">
                  {pgnError}
                </p>
              )}
              <button
                type="submit"
                className="w-full py-1.5 px-3 rounded bg-light-primary text-light-on-primary font-headline text-label-md hover:bg-light-primary-container transition-colors"
              >
                Analyze PGN / Moves
              </button>
            </form>
          </div>
        )}
      </aside>
    </div>
  );
};
