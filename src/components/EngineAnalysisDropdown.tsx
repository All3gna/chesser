import React, { useEffect, useMemo, useRef, useState } from 'react';
import { Chess } from 'chess.js';
import { isAll3gnaBot, OPPONENTS, PlayerProfile } from '../data/matchData';
import { analyzeTopLines, evaluateBoardCp } from '../engine/chessBot';

const ENGINE_OPTIONS: PlayerProfile[] = OPPONENTS.filter(
  (o) => o.category === 'best_engines' || o.category === 'beta_engines'
);

interface EngineAnalysisDropdownProps {
  fen: string;
}

function formatEvalScore(cp: number): string {
  if (Math.abs(cp) >= 90000) {
    return cp > 0 ? '+M' : '-M';
  }
  const pawns = cp / 100;
  return `${pawns >= 0 ? '+' : ''}${pawns.toFixed(2)}`;
}

export const EngineAnalysisDropdown: React.FC<EngineAnalysisDropdownProps> = ({ fen }) => {
  const [selectedEngineId, setSelectedEngineId] = useState<string>('all3gna');
  const [menuOpen, setMenuOpen] = useState<boolean>(false);
  const containerRef = useRef<HTMLDivElement | null>(null);

  const selectedEngine = useMemo(
    () => ENGINE_OPTIONS.find((e) => e.id === selectedEngineId) ?? null,
    [selectedEngineId]
  );

  useEffect(() => {
    const handleOutsideClick = (e: MouseEvent) => {
      if (containerRef.current && !containerRef.current.contains(e.target as Node)) {
        setMenuOpen(false);
      }
    };
    const handleEscape = (e: KeyboardEvent) => {
      if (e.key === 'Escape') setMenuOpen(false);
    };
    document.addEventListener('mousedown', handleOutsideClick);
    document.addEventListener('keydown', handleEscape);
    return () => {
      document.removeEventListener('mousedown', handleOutsideClick);
      document.removeEventListener('keydown', handleEscape);
    };
  }, []);

  const analysis = useMemo(() => {
    if (!selectedEngine) return null;
    const chess = new Chess(fen);
    const evalCp = evaluateBoardCp(chess, selectedEngine.engineStyle);
    const lines = analyzeTopLines(fen, 2, 2, selectedEngine.engineStyle);
    const clamped = Math.max(-700, Math.min(700, evalCp));
    const whiteBarPct =
      Math.abs(evalCp) >= 90000
        ? evalCp > 0
          ? 96
          : 4
        : Math.round(50 + (clamped / 700) * 45);
    return {
      evalCp,
      formattedEval: formatEvalScore(evalCp),
      whiteBarPct,
      lines,
    };
  }, [fen, selectedEngine]);

  return (
    <div
      ref={containerRef}
      className="px-gutter-lg py-gutter-sm border-b border-light-outline-variant dark:border-dark-outline-variant bg-light-surface-container-low dark:bg-dark-surface-container flex flex-col gap-gutter-xs"
    >
      <div className="relative flex items-center justify-between gap-gutter-sm">
        <button
          type="button"
          aria-haspopup="listbox"
          aria-expanded={menuOpen}
          aria-label="Select analysis chess engine"
          onClick={() => setMenuOpen((o) => !o)}
          className="flex-1 min-w-0 flex items-center justify-between gap-gutter-xs px-gutter-sm py-1.5 rounded bg-light-surface-container-lowest dark:bg-dark-surface-container-low border border-light-outline-variant dark:border-dark-outline-variant text-left hover:bg-light-surface-container dark:hover:bg-dark-surface-container-high transition-colors focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-light-primary"
        >
          <div className="flex items-center gap-1.5 min-w-0">
            <span
              className="material-symbols-outlined text-[17px] text-light-primary dark:text-dark-primary shrink-0"
              aria-hidden="true"
            >
              memory
            </span>
            <span
              className={`truncate ${
                selectedEngine && isAll3gnaBot(selectedEngine.id)
                  ? 'font-all3gna text-label-lg text-light-primary dark:text-dark-primary'
                  : 'font-body text-label-md text-light-on-surface dark:text-dark-on-surface'
              }`}
            >
              {selectedEngine ? selectedEngine.name : 'Engine Analysis: Off'}
            </span>
            {selectedEngine && (
              <span className="font-mono text-label-sm text-light-on-surface-variant dark:text-dark-on-surface-variant tabular-nums shrink-0">
                {selectedEngine.rating}
              </span>
            )}
          </div>
          <span
            className="material-symbols-outlined text-[18px] text-light-on-surface-variant dark:text-dark-on-surface-variant shrink-0"
            aria-hidden="true"
          >
            {menuOpen ? 'expand_less' : 'expand_more'}
          </span>
        </button>

        {analysis && (
          <div className="px-2 py-1 rounded bg-light-surface-container-lowest dark:bg-dark-surface-container-low border border-light-outline-variant dark:border-dark-outline-variant font-mono text-label-md font-bold tabular-nums text-light-on-surface dark:text-dark-on-surface shrink-0">
            {analysis.formattedEval}
          </div>
        )}

        {menuOpen && (
          <div
            role="listbox"
            aria-label="Chess analysis engines"
            className="absolute left-0 right-0 top-full mt-1 z-30 rounded-md bg-light-surface-container-lowest dark:bg-dark-surface-container-high border border-light-outline-variant dark:border-dark-outline-variant shadow-lg py-1 max-h-[260px] overflow-y-auto"
          >
            {ENGINE_OPTIONS.map((eng) => {
              const isSelected = selectedEngineId === eng.id;
              return (
                <button
                  key={eng.id}
                  type="button"
                  role="option"
                  aria-selected={isSelected}
                  onClick={() => {
                    setSelectedEngineId(eng.id);
                    setMenuOpen(false);
                  }}
                  className={`w-full px-gutter-sm py-2 text-left flex items-center justify-between gap-2 transition-colors ${
                    isSelected
                      ? 'bg-light-surface-variant dark:bg-dark-surface-variant text-light-primary dark:text-dark-primary'
                      : 'text-light-on-surface dark:text-dark-on-surface hover:bg-light-surface-container-low dark:hover:bg-dark-surface-container'
                  }`}
                >
                  <div className="min-w-0">
                    <p
                      className={`truncate ${
                        isAll3gnaBot(eng.id)
                          ? 'font-all3gna text-label-lg text-light-primary dark:text-dark-primary'
                          : 'font-headline text-label-md'
                      }`}
                    >
                      {eng.title ? `${eng.title} ` : ''}
                      {eng.name}
                    </p>
                    <p className="font-body text-label-sm text-light-on-surface-variant dark:text-dark-on-surface-variant truncate">
                      {eng.badgeLabel}
                    </p>
                  </div>
                  <span className="font-mono text-label-sm tabular-nums shrink-0">
                    {eng.rating}
                  </span>
                </button>
              );
            })}

            <div className="my-1 border-t border-light-outline-variant dark:border-dark-outline-variant" />

            <button
              type="button"
              role="option"
              aria-selected={selectedEngineId === 'off'}
              onClick={() => {
                setSelectedEngineId('off');
                setMenuOpen(false);
              }}
              className={`w-full px-gutter-sm py-2 text-left font-body text-label-md transition-colors ${
                selectedEngineId === 'off'
                  ? 'bg-light-surface-variant dark:bg-dark-surface-variant text-light-primary dark:text-dark-primary'
                  : 'text-light-on-surface-variant dark:text-dark-on-surface-variant hover:bg-light-surface-container-low dark:hover:bg-dark-surface-container'
              }`}
            >
              Off (Disable real-time analysis)
            </button>
          </div>
        )}
      </div>

      {/* Real-time evaluation bar & candidate lines */}
      {analysis && (
        <div className="flex flex-col gap-1">
          <div
            className="w-full h-1.5 rounded-full overflow-hidden bg-[#2D3133] border border-light-outline-variant dark:border-dark-outline-variant"
            aria-hidden="true"
          >
            <div
              className="h-full bg-light-surface-container-lowest transition-all duration-200"
              style={{ width: `${analysis.whiteBarPct}%` }}
            />
          </div>

          {analysis.lines.length > 0 && (
            <div className="flex items-center justify-between gap-2 font-mono text-label-sm tabular-nums text-light-on-surface-variant dark:text-dark-on-surface-variant">
              <span className="truncate">
                Best: <strong className="text-light-on-surface dark:text-dark-on-surface">{analysis.lines[0].continuation.join(' ')}</strong>
              </span>
              {analysis.lines[1] && (
                <span className="truncate opacity-80 hidden sm:inline">
                  Alt: {analysis.lines[1].san} ({formatEvalScore(analysis.lines[1].evalCp)})
                </span>
              )}
            </div>
          )}
        </div>
      )}
    </div>
  );
};
