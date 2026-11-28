import React, { useEffect, useMemo, useState } from 'react';
import { Chess, PieceSymbol, Square } from 'chess.js';
import { computePuzzleRatingDelta, fetchLichessDailyPuzzle } from '../data/lichessLiveApi';
import { CHESS_PUZZLES, ChessPuzzle, DAILY_PUZZLES, PuzzleTheme } from '../data/matchData';
import { playChessSound } from '../utils/sound';
import { Chessboard } from './Chessboard';
import { AppSettings } from './SettingsModal';

interface PuzzlesViewProps {
  settings: AppSettings;
}

const THEME_FILTERS: Array<'All' | PuzzleTheme> = [
  'All',
  'Pins',
  'Forks',
  'Skewers',
  'Back Rank',
  'Mate Patterns',
];

const RATING_BANDS = [
  { id: 'all', label: 'All' },
  { id: 'u1500', label: '<1500' },
  { id: '1500_1999', label: '1500–1999' },
  { id: '2000p', label: '2000+' },
] as const;

type RatingBandId = (typeof RATING_BANDS)[number]['id'];

const PUZZLE_RATING_KEY = 'grandsquare_puzzle_elo_v1';

function loadPuzzleRating(): number {
  try {
    const raw = localStorage.getItem(PUZZLE_RATING_KEY);
    if (!raw) return 1840;
    const parsed = Number(raw);
    return Number.isFinite(parsed) && parsed >= 400 ? parsed : 1840;
  } catch {
    return 1840;
  }
}

function getUtcDayKey(nowMs: number): string {
  return new Date(nowMs).toISOString().slice(0, 10);
}

function getDailyPuzzleIndex(nowMs: number): number {
  const dayNumber = Math.floor(nowMs / 86_400_000);
  return dayNumber % DAILY_PUZZLES.length;
}

function formatCountdownToMidnightUtc(nowMs: number): string {
  const msInDay = 86_400_000;
  const remainingMs = msInDay - (nowMs % msInDay);
  const totalSec = Math.floor(remainingMs / 1000);
  const hrs = Math.floor(totalSec / 3600);
  const mins = Math.floor((totalSec % 3600) / 60);
  const secs = totalSec % 60;
  return `${String(hrs).padStart(2, '0')}:${String(mins).padStart(2, '0')}:${String(secs).padStart(2, '0')}`;
}

export const PuzzlesView: React.FC<PuzzlesViewProps> = ({ settings }) => {
  const [nowMs, setNowMs] = useState<number>(() => Date.now());
  const [mode, setMode] = useState<'daily' | 'themes' | 'lichess'>('themes');
  const [selectedTheme, setSelectedTheme] = useState<'All' | PuzzleTheme>('All');
  const [ratingBand, setRatingBand] = useState<RatingBandId>('all');
  const [puzzleIdx, setPuzzleIdx] = useState(0);
  const [ratedMode, setRatedMode] = useState<boolean>(true);
  const [puzzleElo, setPuzzleElo] = useState<number>(loadPuzzleRating);
  const [lastDelta, setLastDelta] = useState<number | null>(null);
  const [streak, setStreak] = useState<number>(0);

  const [lichessPuzzle, setLichessPuzzle] = useState<ChessPuzzle | null>(null);
  const [loadingLichess, setLoadingLichess] = useState<boolean>(false);
  const [lichessNote, setLichessNote] = useState<string>('');

  const dayKey = getUtcDayKey(nowMs);
  const dailyStorageKey = `grandsquare_daily_puzzle_${dayKey}`;
  const dailyPuzzle = DAILY_PUZZLES[getDailyPuzzleIndex(nowMs)];
  const countdownText = formatCountdownToMidnightUtc(nowMs);

  const [dailySolved, setDailySolved] = useState<boolean>(() => {
    try {
      return localStorage.getItem(`grandsquare_daily_puzzle_${getUtcDayKey(Date.now())}`) === 'solved';
    } catch {
      return false;
    }
  });

  useEffect(() => {
    try {
      localStorage.setItem(PUZZLE_RATING_KEY, String(puzzleElo));
    } catch {
      // ignore storage errors
    }
  }, [puzzleElo]);

  // Live 24-hour countdown tick + automatic midnight rotation
  useEffect(() => {
    const timer = window.setInterval(() => {
      const nextNow = Date.now();
      setNowMs(nextNow);
      const nextKey = `grandsquare_daily_puzzle_${getUtcDayKey(nextNow)}`;
      try {
        setDailySolved(localStorage.getItem(nextKey) === 'solved');
      } catch {
        // ignore
      }
    }, 1000);
    return () => window.clearInterval(timer);
  }, []);

  const filteredPuzzles = useMemo(() => {
    return CHESS_PUZZLES.filter((p) => {
      if (selectedTheme !== 'All' && p.theme !== selectedTheme) return false;
      if (ratingBand === 'u1500' && p.rating >= 1500) return false;
      if (ratingBand === '1500_1999' && (p.rating < 1500 || p.rating >= 2000)) return false;
      if (ratingBand === '2000p' && p.rating < 2000) return false;
      return true;
    });
  }, [selectedTheme, ratingBand]);

  const safeIdx = puzzleIdx < filteredPuzzles.length ? puzzleIdx : 0;
  const puzzle =
    mode === 'daily'
      ? dailyPuzzle
      : mode === 'lichess' && lichessPuzzle
      ? lichessPuzzle
      : filteredPuzzles[safeIdx] ?? CHESS_PUZZLES[0];

  const [fen, setFen] = useState(puzzle.fen);
  const [stepIdx, setStepIdx] = useState(0);
  const [status, setStatus] = useState<'solving' | 'wrong' | 'solved'>('solving');
  const [hintSquares, setHintSquares] = useState<string[]>([]);
  const [solvedIds, setSolvedIds] = useState<string[]>([]);
  const [ratedAppliedForPuzzle, setRatedAppliedForPuzzle] = useState<boolean>(false);

  useEffect(() => {
    setFen(puzzle.fen);
    setStepIdx(0);
    setStatus('solving');
    setHintSquares([]);
    setRatedAppliedForPuzzle(false);
    setLastDelta(null);
  }, [puzzle]);

  const chess = useMemo(() => new Chess(fen), [fen]);

  const handleLoadLichessDaily = async () => {
    setLoadingLichess(true);
    setLichessNote('');
    const res = await fetchLichessDailyPuzzle();
    if (res.puzzle) {
      setLichessPuzzle(res.puzzle);
      setMode('lichess');
      setLichessNote('Loaded live puzzle from lichess.org');
    } else {
      setMode('daily');
      setLichessNote('Live Lichess puzzle offline — showing curated Daily Challenge');
    }
    setLoadingLichess(false);
  };

  const handleThemeSelect = (theme: 'All' | PuzzleTheme) => {
    setMode('themes');
    setSelectedTheme(theme);
    setPuzzleIdx(0);
  };

  const applyEloOutcome = (solved: boolean) => {
    if (!ratedMode || ratedAppliedForPuzzle) return;
    const delta = computePuzzleRatingDelta(puzzleElo, puzzle.rating, solved);
    setPuzzleElo((prev) => Math.max(400, prev + delta));
    setLastDelta(delta);
    setRatedAppliedForPuzzle(true);
    setStreak((s) => (solved ? s + 1 : 0));
  };

  const handleMove = (from: Square, to: Square, promotion?: PieceSymbol): boolean => {
    if (status === 'solved') return false;

    const next = new Chess(fen);
    try {
      const move = next.move({ from, to, promotion });
      if (!move) return false;

      const expectedSan = puzzle.solutionSan[stepIdx];
      if (move.san !== expectedSan) {
        setStatus('wrong');
        applyEloOutcome(false);
        playChessSound('puzzle-fail', settings.soundEnabled);
        return false;
      }

      setFen(next.fen());
      setHintSquares([]);
      const nextStep = stepIdx + 1;

      if (nextStep >= puzzle.solutionSan.length) {
        setStepIdx(nextStep);
        setStatus('solved');
        applyEloOutcome(true);
        setSolvedIds((prev) => (prev.includes(puzzle.id) ? prev : [...prev, puzzle.id]));
        if (mode === 'daily') {
          setDailySolved(true);
          try {
            localStorage.setItem(dailyStorageKey, 'solved');
          } catch {
            // ignore
          }
        }
        playChessSound('puzzle-pass', settings.soundEnabled);
        return true;
      }

      // Opponent forced reply
      playChessSound('move', settings.soundEnabled);
      setStepIdx(nextStep);
      window.setTimeout(() => {
        const replyBoard = new Chess(next.fen());
        const replySan = puzzle.solutionSan[nextStep];
        const replyMove = replyBoard.move(replySan);
        if (replyMove) {
          setFen(replyBoard.fen());
          setStepIdx(nextStep + 1);
          playChessSound(replyMove.captured ? 'capture' : 'move', settings.soundEnabled);
        }
      }, 420);

      return true;
    } catch {
      return false;
    }
  };

  const handleHint = () => {
    const expectedSan = puzzle.solutionSan[stepIdx];
    if (!expectedSan) return;
    const probe = new Chess(fen);
    const legal = probe.moves({ verbose: true });
    const match = legal.find((m) => m.san === expectedSan);
    if (match) {
      setHintSquares([match.from]);
    }
  };

  return (
    <div className="w-full max-w-[1040px] grid grid-cols-1 lg:grid-cols-[minmax(0,1fr)_380px] gap-gutter-lg items-start">
      <section className="flex flex-col gap-gutter-sm w-full max-w-[580px] mx-auto">
        <div className="flex items-center justify-between px-gutter-md py-gutter-sm rounded-md bg-light-surface-container-lowest dark:bg-dark-surface-container-low border border-light-outline-variant dark:border-dark-outline-variant">
          <div>
            <span className="font-headline text-title-md text-light-on-surface dark:text-dark-on-surface">
              {puzzle.title}
            </span>
            <p className="font-body text-label-sm text-light-on-surface-variant dark:text-dark-on-surface-variant">
              {mode === 'daily'
                ? `Puzzle of the Day · ${dayKey}`
                : mode === 'lichess'
                ? 'Live Lichess Puzzle'
                : puzzle.theme}{' '}
              · {chess.turn() === 'w' ? 'White to move' : 'Black to move'}
            </p>
          </div>
          <span className="font-mono text-label-lg text-light-primary dark:text-dark-primary tabular-nums">
            Puzzle {puzzle.rating}
          </span>
        </div>

        <Chessboard
          fen={fen}
          interactive={status !== 'solved'}
          allowedColor={chess.turn()}
          hintSquares={hintSquares}
          showCoordinates={settings.showCoordinates}
          showLegalMoves={settings.showLegalMoves}
          autoQueen={settings.autoQueen}
          onMove={handleMove}
        />
      </section>

      <aside className="rounded-md bg-light-surface-container-lowest dark:bg-dark-surface-container-low border border-light-outline-variant dark:border-dark-outline-variant p-gutter-lg flex flex-col gap-gutter-md">
        {/* Live Puzzle Elo Banner */}
        <div className="flex items-center justify-between gap-2 rounded bg-light-surface-container-low dark:bg-dark-surface-container border border-light-outline-variant dark:border-dark-outline-variant p-gutter-sm">
          <div>
            <p className="font-body text-label-sm text-light-on-surface-variant dark:text-dark-on-surface-variant">
              Your Live Puzzle Rating
            </p>
            <div className="flex items-center gap-2">
              <span className="font-mono text-title-lg font-bold text-light-primary dark:text-dark-primary tabular-nums">
                {puzzleElo}
              </span>
              {lastDelta !== null && (
                <span
                  className={`font-mono text-label-md font-bold tabular-nums ${
                    lastDelta >= 0 ? 'text-success' : 'text-light-error dark:text-dark-error'
                  }`}
                >
                  {lastDelta >= 0 ? `+${lastDelta}` : lastDelta}
                </span>
              )}
              <span className="font-mono text-label-sm text-light-on-surface-variant tabular-nums">
                · Streak {streak}
              </span>
            </div>
          </div>

          <button
            type="button"
            onClick={() => setRatedMode((r) => !r)}
            className={`px-2.5 py-1 rounded font-body text-label-sm font-semibold border transition-colors ${
              ratedMode
                ? 'bg-light-primary text-light-on-primary border-light-primary'
                : 'bg-light-surface-container-lowest dark:bg-dark-surface-container-high text-light-on-surface-variant border-light-outline-variant'
            }`}
          >
            {ratedMode ? 'Rated On' : 'Practice'}
          </button>
        </div>

        <header className="flex items-center justify-between border-b border-light-outline-variant dark:border-dark-outline-variant pb-gutter-sm">
          <div>
            <p className="font-body text-label-sm text-light-on-surface-variant dark:text-dark-on-surface-variant">
              {mode === 'daily'
                ? 'Curated Daily Challenge'
                : mode === 'lichess'
                ? 'Lichess Daily Live'
                : 'Live Rated Tactical Trainer'}
            </p>
            <h1 className="font-headline text-title-lg text-light-on-surface dark:text-dark-on-surface">
              {mode === 'daily'
                ? 'Puzzle of the Day'
                : mode === 'lichess'
                ? 'Lichess Live Puzzle'
                : `Puzzle ${safeIdx + 1} of ${filteredPuzzles.length}`}
            </h1>
          </div>
          <span className="font-mono text-label-md text-success tabular-nums font-bold">
            {solvedIds.length} solved
          </span>
        </header>

        {/* Daily & Lichess Live Quick Cards */}
        <div className="grid grid-cols-2 gap-gutter-xs">
          <button
            type="button"
            onClick={() => setMode('daily')}
            className={`p-2 rounded border text-left transition-colors ${
              mode === 'daily'
                ? 'bg-light-surface-variant dark:bg-dark-surface-variant border-light-primary dark:border-dark-primary'
                : 'bg-light-surface-container-low dark:bg-dark-surface-container border-light-outline-variant dark:border-dark-outline-variant'
            }`}
          >
            <p className="font-headline text-label-md text-light-on-surface dark:text-dark-on-surface">
              Puzzle of the Day
            </p>
            <p className="font-mono text-label-sm text-light-on-surface-variant tabular-nums">
              {dailySolved ? 'Solved today' : countdownText}
            </p>
          </button>

          <button
            type="button"
            onClick={() => void handleLoadLichessDaily()}
            disabled={loadingLichess}
            className={`p-2 rounded border text-left transition-colors ${
              mode === 'lichess'
                ? 'bg-light-surface-variant dark:bg-dark-surface-variant border-light-primary dark:border-dark-primary'
                : 'bg-light-surface-container-low dark:bg-dark-surface-container border-light-outline-variant dark:border-dark-outline-variant'
            }`}
          >
            <p className="font-headline text-label-md text-light-on-surface dark:text-dark-on-surface">
              {loadingLichess ? 'Syncing...' : 'Lichess Live'}
            </p>
            <p className="font-body text-label-sm text-light-primary dark:text-dark-primary">
              Fetch live challenge
            </p>
          </button>
        </div>

        {lichessNote && (
          <p className="font-body text-label-sm text-light-on-surface-variant dark:text-dark-on-surface-variant">
            {lichessNote}
          </p>
        )}

        {/* Rating Band Filter */}
        <div>
          <p className="font-body text-label-sm text-light-on-surface-variant dark:text-dark-on-surface-variant mb-1">
            Rating Range ({filteredPuzzles.length} puzzles)
          </p>
          <div className="grid grid-cols-4 gap-1">
            {RATING_BANDS.map((band) => (
              <button
                key={band.id}
                type="button"
                onClick={() => {
                  setMode('themes');
                  setRatingBand(band.id);
                  setPuzzleIdx(0);
                }}
                className={`px-1.5 py-1 rounded text-label-sm font-mono transition-colors ${
                  mode === 'themes' && ratingBand === band.id
                    ? 'bg-light-primary text-light-on-primary'
                    : 'bg-light-surface-container dark:bg-dark-surface-container text-light-on-surface-variant'
                }`}
              >
                {band.label}
              </button>
            ))}
          </div>
        </div>

        {/* Tactical Theme Filter */}
        <div>
          <p className="font-body text-label-sm text-light-on-surface-variant dark:text-dark-on-surface-variant mb-1">
            Tactical Theme
          </p>
          <div
            role="group"
            aria-label="Filter puzzles by tactical theme"
            className="flex flex-wrap gap-1.5"
          >
            {THEME_FILTERS.map((theme) => {
              const count =
                theme === 'All'
                  ? CHESS_PUZZLES.length
                  : CHESS_PUZZLES.filter((p) => p.theme === theme).length;
              const isActive = mode === 'themes' && selectedTheme === theme;
              return (
                <button
                  key={theme}
                  type="button"
                  aria-pressed={isActive}
                  onClick={() => handleThemeSelect(theme)}
                  className={`px-2.5 py-1 rounded text-label-sm font-body transition-colors whitespace-nowrap ${
                    isActive
                      ? 'bg-light-primary text-light-on-primary'
                      : 'bg-light-surface-container dark:bg-dark-surface-container text-light-on-surface-variant dark:text-dark-on-surface-variant hover:text-light-on-surface dark:hover:text-dark-on-surface'
                  }`}
                >
                  {theme} ({count})
                </button>
              );
            })}
          </div>
        </div>

        <div className="p-gutter-md rounded bg-light-surface-container-low dark:bg-dark-surface-container border border-light-outline-variant dark:border-dark-outline-variant">
          {status === 'solving' && (
            <p className="font-body text-body-md text-light-on-surface dark:text-dark-on-surface">
              Find the strongest continuation for {chess.turn() === 'w' ? 'White' : 'Black'}.
            </p>
          )}
          {status === 'wrong' && (
            <p className="font-body text-body-md text-light-error dark:text-dark-error font-medium">
              Not the tactical refutation{lastDelta !== null ? ` (${lastDelta} Elo)` : ''} — try another move or ask for a hint.
            </p>
          )}
          {status === 'solved' && (
            <p className="font-body text-body-md text-success font-medium">
              Solved cleanly{lastDelta !== null ? ` (+${lastDelta} Elo)` : ''}! Sequence:{' '}
              {puzzle.solutionSan.join(' ')}
            </p>
          )}
          {hintSquares.length > 0 && status !== 'solved' && (
            <p className="mt-gutter-xs font-body text-label-sm text-light-on-surface-variant dark:text-dark-on-surface-variant">
              Hint: {puzzle.hintText}
            </p>
          )}
        </div>

        <div className="grid grid-cols-2 gap-gutter-sm">
          <button
            type="button"
            onClick={handleHint}
            disabled={status === 'solved'}
            className="py-gutter-xs px-gutter-md min-h-[40px] rounded border border-light-outline-variant dark:border-dark-outline-variant bg-light-surface-container-low dark:bg-dark-surface-container text-light-on-surface dark:text-dark-on-surface font-body text-label-lg hover:bg-light-surface-container disabled:opacity-40 transition-colors"
          >
            Hint
          </button>
          <button
            type="button"
            onClick={() => {
              setFen(puzzle.fen);
              setStepIdx(0);
              setStatus('solving');
              setHintSquares([]);
            }}
            className="py-gutter-xs px-gutter-md min-h-[40px] rounded border border-light-outline-variant dark:border-dark-outline-variant bg-light-surface-container-low dark:bg-dark-surface-container text-light-on-surface dark:text-dark-on-surface font-body text-label-lg hover:bg-light-surface-container transition-colors"
          >
            Reset
          </button>
        </div>

        {mode !== 'themes' ? (
          <button
            type="button"
            onClick={() => handleThemeSelect('All')}
            className="w-full py-gutter-xs px-gutter-md min-h-[40px] rounded bg-light-primary text-light-on-primary font-body text-label-lg hover:bg-light-primary-container transition-colors"
          >
            Browse All {CHESS_PUZZLES.length} Rated Puzzles
          </button>
        ) : (
          <div className="grid grid-cols-2 gap-gutter-sm">
            <button
              type="button"
              disabled={filteredPuzzles.length <= 1}
              onClick={() =>
                setPuzzleIdx((i) => (i - 1 + filteredPuzzles.length) % filteredPuzzles.length)
              }
              className="py-gutter-xs px-gutter-md min-h-[40px] rounded border border-light-outline-variant dark:border-dark-outline-variant bg-light-surface-container-low dark:bg-dark-surface-container text-light-on-surface dark:text-dark-on-surface font-body text-label-lg hover:bg-light-surface-container disabled:opacity-40 transition-colors"
            >
              Previous
            </button>
            <button
              type="button"
              disabled={filteredPuzzles.length <= 1}
              onClick={() => setPuzzleIdx((i) => (i + 1) % filteredPuzzles.length)}
              className="py-gutter-xs px-gutter-md min-h-[40px] rounded bg-light-primary text-light-on-primary font-body text-label-lg hover:bg-light-primary-container disabled:opacity-40 transition-colors"
            >
              Next Puzzle
            </button>
          </div>
        )}
      </aside>
    </div>
  );
};
