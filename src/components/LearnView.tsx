import React, { useMemo, useState } from 'react';
import { Chess } from 'chess.js';
import { OPENING_LESSONS } from '../data/matchData';
import { Chessboard } from './Chessboard';
import { AppSettings } from './SettingsModal';

interface LearnViewProps {
  settings: AppSettings;
  onPracticePosition: (fen: string, title: string, eco: string) => void;
}

export const LearnView: React.FC<LearnViewProps> = ({ settings, onPracticePosition }) => {
  const [lessonIdx, setLessonIdx] = useState(0);
  const [moveIdx, setMoveIdx] = useState(4);

  const lesson = OPENING_LESSONS[lessonIdx];

  const { fen, lastMove } = useMemo(() => {
    const chess = new Chess();
    let lm: { from: string; to: string } | null = null;
    for (let i = 0; i < Math.min(moveIdx, lesson.moves.length); i++) {
      const res = chess.move(lesson.moves[i].san);
      if (res) lm = { from: res.from, to: res.to };
    }
    return { fen: chess.fen(), lastMove: lm };
  }, [lesson, moveIdx]);

  const currentNote =
    moveIdx > 0 && lesson.moves[moveIdx - 1]
      ? lesson.moves[moveIdx - 1].note
      : lesson.summary;

  return (
    <div className="w-full max-w-[1000px] grid grid-cols-1 lg:grid-cols-[minmax(0,1fr)_360px] gap-gutter-lg items-start">
      <section className="flex flex-col gap-gutter-sm w-full max-w-[580px] mx-auto">
        <div className="flex items-center justify-between px-gutter-md py-gutter-sm rounded-md bg-light-surface-container-lowest dark:bg-dark-surface-container-low border border-light-outline-variant dark:border-dark-outline-variant">
          <div>
            <span className="font-headline text-title-md text-light-on-surface dark:text-dark-on-surface">
              {lesson.name}
            </span>
            <p className="font-body text-label-sm text-light-on-surface-variant dark:text-dark-on-surface-variant">
              ECO {lesson.eco} · {lesson.level}
            </p>
          </div>
          <span className="font-mono text-label-md text-light-primary dark:text-dark-primary tabular-nums">
            Move {moveIdx}/{lesson.moves.length}
          </span>
        </div>

        <Chessboard
          fen={fen}
          interactive={false}
          lastMove={lastMove}
          showCoordinates={settings.showCoordinates}
          showLegalMoves={false}
          onMove={() => false}
        />
      </section>

      <aside className="rounded-md bg-light-surface-container-lowest dark:bg-dark-surface-container-low border border-light-outline-variant dark:border-dark-outline-variant p-gutter-lg flex flex-col gap-gutter-md">
        <div className="flex flex-col gap-gutter-xs">
          <p className="font-body text-label-sm text-light-on-surface-variant dark:text-dark-on-surface-variant">
            Opening Repertoire
          </p>
          <div className="flex flex-col gap-1">
            {OPENING_LESSONS.map((op, idx) => (
              <button
                key={op.id}
                type="button"
                onClick={() => {
                  setLessonIdx(idx);
                  setMoveIdx(Math.min(4, op.moves.length));
                }}
                className={`px-gutter-sm py-gutter-xs rounded border text-left transition-colors ${
                  idx === lessonIdx
                    ? 'bg-light-surface-variant dark:bg-dark-surface-variant border-light-primary dark:border-dark-primary text-light-primary dark:text-dark-primary'
                    : 'bg-light-surface-container-low dark:bg-dark-surface-container border-light-outline-variant dark:border-dark-outline-variant text-light-on-surface dark:text-dark-on-surface'
                }`}
              >
                <span className="font-headline text-label-lg">{op.name}</span>
                <span className="ml-2 font-mono text-label-sm opacity-75">{op.eco}</span>
              </button>
            ))}
          </div>
        </div>

        <div className="p-gutter-md rounded bg-light-surface-container-low dark:bg-dark-surface-container border border-light-outline-variant dark:border-dark-outline-variant">
          <p className="font-body text-body-md text-light-on-surface dark:text-dark-on-surface">
            {currentNote}
          </p>
        </div>

        <div className="flex flex-wrap gap-1.5">
          {lesson.moves.map((m, i) => (
            <button
              key={i}
              type="button"
              onClick={() => setMoveIdx(i + 1)}
              className={`px-2 py-1 rounded font-mono text-mono-md tabular-nums ${
                moveIdx === i + 1
                  ? 'bg-board-highlight text-light-on-surface font-bold'
                  : 'bg-light-surface-container dark:bg-dark-surface-container text-light-on-surface dark:text-dark-on-surface'
              }`}
            >
              {i % 2 === 0 ? `${Math.floor(i / 2) + 1}. ` : ''}
              {m.san}
            </button>
          ))}
        </div>

        <div className="grid grid-cols-2 gap-gutter-sm">
          <button
            type="button"
            disabled={moveIdx <= 0}
            onClick={() => setMoveIdx((i) => Math.max(0, i - 1))}
            className="py-gutter-xs px-gutter-md min-h-[40px] rounded border border-light-outline-variant dark:border-dark-outline-variant text-light-on-surface dark:text-dark-on-surface font-body text-label-lg disabled:opacity-40"
          >
            Previous
          </button>
          <button
            type="button"
            disabled={moveIdx >= lesson.moves.length}
            onClick={() => setMoveIdx((i) => Math.min(lesson.moves.length, i + 1))}
            className="py-gutter-xs px-gutter-md min-h-[40px] rounded border border-light-outline-variant dark:border-dark-outline-variant text-light-on-surface dark:text-dark-on-surface font-body text-label-lg disabled:opacity-40"
          >
            Next
          </button>
        </div>

        <button
          type="button"
          onClick={() => onPracticePosition(fen, lesson.name, `ECO ${lesson.eco} · ${lesson.level}`)}
          className="w-full py-gutter-xs px-gutter-md min-h-[40px] rounded bg-light-primary text-light-on-primary font-body text-label-lg hover:bg-light-primary-container transition-colors"
        >
          Practice from this position
        </button>
      </aside>
    </div>
  );
};
