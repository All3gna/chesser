import React, { useState } from 'react';
import {
  BOARD_THEMES,
  getBoardTheme,
  getPieceDesign,
  PIECE_DESIGNS,
} from '../data/chessThemes';
import { playChessSound } from '../utils/sound';
import { ChessPieceSvg } from './ChessPieceSvg';

export interface AppSettings {
  theme: 'light' | 'dark';
  soundEnabled: boolean;
  showCoordinates: boolean;
  showLegalMoves: boolean;
  autoQueen: boolean;
  pieceDesignId: string;
  boardThemeId: string;
}

interface SettingsModalProps {
  open: boolean;
  settings: AppSettings;
  onUpdate: (patch: Partial<AppSettings>) => void;
  onClose: () => void;
}

export const SettingsModal: React.FC<SettingsModalProps> = ({
  open,
  settings,
  onUpdate,
  onClose,
}) => {
  const [activeTab, setActiveTab] = useState<'general' | 'pieces' | 'boards'>('general');

  if (!open) return null;

  const currentPiece = getPieceDesign(settings.pieceDesignId);
  const currentBoard = getBoardTheme(settings.boardThemeId);

  const ToggleRow: React.FC<{
    label: string;
    description: string;
    checked: boolean;
    onChange: (next: boolean) => void;
  }> = ({ label, description, checked, onChange }) => (
    <div className="flex items-center justify-between gap-gutter-md py-gutter-sm border-b border-light-outline-variant dark:border-dark-outline-variant last:border-b-0">
      <div>
        <p className="font-body text-label-lg text-light-on-surface dark:text-dark-on-surface">
          {label}
        </p>
        <p className="font-body text-label-sm text-light-on-surface-variant dark:text-dark-on-surface-variant">
          {description}
        </p>
      </div>
      <button
        type="button"
        role="switch"
        aria-checked={checked}
        onClick={() => onChange(!checked)}
        className={`relative inline-flex h-6 w-11 shrink-0 items-center rounded-full transition-colors focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-light-primary ${
          checked
            ? 'bg-light-primary dark:bg-dark-primary'
            : 'bg-light-surface-container-highest dark:bg-dark-surface-container-highest'
        }`}
      >
        <span
          className={`inline-block h-4 w-4 rounded-full bg-light-on-primary dark:bg-dark-on-primary transition-transform ${
            checked ? 'translate-x-6' : 'translate-x-1'
          }`}
        />
      </button>
    </div>
  );

  return (
    <div
      role="dialog"
      aria-modal="true"
      aria-labelledby="settings-title"
      className="fixed inset-0 z-50 flex items-center justify-center bg-light-on-surface/40 backdrop-blur-[2px] p-gutter-md"
      onClick={onClose}
    >
      <div
        className="w-full max-w-3xl rounded-md bg-light-surface-container-lowest dark:bg-dark-surface-container-low border border-light-outline-variant dark:border-dark-outline-variant shadow-xl overflow-hidden flex flex-col max-h-[90vh]"
        onClick={(e) => e.stopPropagation()}
      >
        <header className="px-gutter-lg py-gutter-md border-b border-light-outline-variant dark:border-dark-outline-variant flex items-center justify-between shrink-0">
          <div>
            <h2
              id="settings-title"
              className="font-headline text-title-lg text-light-on-surface dark:text-dark-on-surface"
            >
              Board, Pieces &amp; Match Settings
            </h2>
            <p className="font-body text-label-sm text-light-on-surface-variant dark:text-dark-on-surface-variant">
              Pieces: {currentPiece.name} · Board: {currentBoard.name}
            </p>
          </div>
          <button
            type="button"
            aria-label="Close settings"
            onClick={onClose}
            className="inline-flex items-center justify-center w-9 h-9 rounded text-light-on-surface-variant dark:text-dark-on-surface-variant hover:bg-light-surface-container dark:hover:bg-dark-surface-container"
          >
            <span className="material-symbols-outlined text-[20px]" aria-hidden="true">
              close
            </span>
          </button>
        </header>

        {/* Settings Studio Tabs */}
        <div className="px-gutter-lg pt-gutter-sm border-b border-light-outline-variant dark:border-dark-outline-variant bg-light-surface-container-low dark:bg-dark-surface-container shrink-0">
          <div role="tablist" aria-label="Settings categories" className="flex items-center gap-1">
            {(
              [
                { id: 'general', label: 'Match & Audio' },
                { id: 'pieces', label: `Piece Designs (${PIECE_DESIGNS.length})` },
                { id: 'boards', label: `Board Themes (${BOARD_THEMES.length})` },
              ] as const
            ).map((tab) => {
              const active = activeTab === tab.id;
              return (
                <button
                  key={tab.id}
                  type="button"
                  role="tab"
                  aria-selected={active}
                  onClick={() => setActiveTab(tab.id)}
                  className={`px-3 py-2 font-body text-label-md border-b-2 transition-colors whitespace-nowrap ${
                    active
                      ? 'border-light-primary dark:border-dark-primary text-light-primary dark:text-dark-primary font-semibold'
                      : 'border-transparent text-light-on-surface-variant dark:text-dark-on-surface-variant hover:text-light-on-surface dark:hover:text-dark-on-surface'
                  }`}
                >
                  {tab.label}
                </button>
              );
            })}
          </div>
        </div>

        <div className="px-gutter-lg py-gutter-md overflow-y-auto flex-1">
          {activeTab === 'general' && (
            <div className="flex flex-col gap-gutter-sm">
              <div className="flex items-center justify-between gap-gutter-md py-gutter-sm border-b border-light-outline-variant dark:border-dark-outline-variant">
                <div>
                  <p className="font-body text-label-lg text-light-on-surface dark:text-dark-on-surface">
                    Appearance
                  </p>
                  <p className="font-body text-label-sm text-light-on-surface-variant dark:text-dark-on-surface-variant">
                    Switch between light and dark arena surfaces
                  </p>
                </div>
                <div className="flex items-center gap-1 p-1 rounded bg-light-surface-container dark:bg-dark-surface-container border border-light-outline-variant dark:border-dark-outline-variant">
                  {(['light', 'dark'] as const).map((mode) => (
                    <button
                      key={mode}
                      type="button"
                      onClick={() => onUpdate({ theme: mode })}
                      className={`px-3 py-1 rounded-sm font-body text-label-md capitalize transition-colors ${
                        settings.theme === mode
                          ? 'bg-light-surface-container-lowest dark:bg-dark-surface-container-high text-light-on-surface dark:text-dark-on-surface shadow-sm'
                          : 'text-light-on-surface-variant dark:text-dark-on-surface-variant'
                      }`}
                    >
                      {mode}
                    </button>
                  ))}
                </div>
              </div>

              <div className="flex items-center justify-between gap-gutter-md py-gutter-sm border-b border-light-outline-variant dark:border-dark-outline-variant">
                <div className="min-w-0">
                  <p className="font-body text-label-lg text-light-on-surface dark:text-dark-on-surface">
                    Move audio feedback
                  </p>
                  <p className="font-body text-label-sm text-light-on-surface-variant dark:text-dark-on-surface-variant">
                    Enable or disable sound effects for moves, captures, and checks during matches
                  </p>
                </div>
                <div className="flex items-center gap-gutter-xs shrink-0">
                  <button
                    type="button"
                    onClick={() => playChessSound('move', true)}
                    disabled={!settings.soundEnabled}
                    aria-label="Test move sound"
                    className="px-2.5 py-1 rounded border border-light-outline-variant dark:border-dark-outline-variant bg-light-surface-container-low dark:bg-dark-surface-container text-light-on-surface dark:text-dark-on-surface font-body text-label-sm hover:bg-light-surface-container disabled:opacity-40 transition-colors"
                  >
                    Test
                  </button>
                  <button
                    type="button"
                    role="switch"
                    aria-label="Move audio feedback"
                    aria-checked={settings.soundEnabled}
                    onClick={() => {
                      const next = !settings.soundEnabled;
                      onUpdate({ soundEnabled: next });
                      if (next) playChessSound('move', true);
                    }}
                    className={`relative inline-flex h-6 w-11 shrink-0 items-center rounded-full transition-colors focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-light-primary ${
                      settings.soundEnabled
                        ? 'bg-light-primary dark:bg-dark-primary'
                        : 'bg-light-surface-container-highest dark:bg-dark-surface-container-highest'
                    }`}
                  >
                    <span
                      className={`inline-block h-4 w-4 rounded-full bg-light-on-primary dark:bg-dark-on-primary transition-transform ${
                        settings.soundEnabled ? 'translate-x-6' : 'translate-x-1'
                      }`}
                    />
                  </button>
                </div>
              </div>

              <ToggleRow
                label="Board coordinates"
                description="Display rank numbers and file letters on edge squares"
                checked={settings.showCoordinates}
                onChange={(val) => onUpdate({ showCoordinates: val })}
              />
              <ToggleRow
                label="Legal move indicators"
                description="Show valid destination dots when a piece is selected"
                checked={settings.showLegalMoves}
                onChange={(val) => onUpdate({ showLegalMoves: val })}
              />
              <ToggleRow
                label="Auto-promote to Queen"
                description="Automatically choose Queen on pawn promotion"
                checked={settings.autoQueen}
                onChange={(val) => onUpdate({ autoQueen: val })}
              />
            </div>
          )}

          {activeTab === 'pieces' && (
            <div className="flex flex-col gap-gutter-sm">
              <p className="font-body text-label-sm text-light-on-surface-variant dark:text-dark-on-surface-variant">
                Select any of the 20 handcrafted chess piece designs. Changes apply immediately across all live boards, puzzles, and replays.
              </p>
              <div
                role="radiogroup"
                aria-label="Chess piece designs"
                className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-gutter-xs"
              >
                {PIECE_DESIGNS.map((design) => {
                  const selected = currentPiece.id === design.id;
                  return (
                    <button
                      key={design.id}
                      type="button"
                      role="radio"
                      aria-checked={selected}
                      onClick={() => onUpdate({ pieceDesignId: design.id })}
                      className={`p-2.5 rounded border text-left transition-colors flex flex-col gap-1.5 ${
                        selected
                          ? 'bg-light-surface-variant dark:bg-dark-surface-variant border-light-primary dark:border-dark-primary'
                          : 'bg-light-surface-container-low dark:bg-dark-surface-container border-light-outline-variant dark:border-dark-outline-variant hover:border-light-primary/60'
                      }`}
                    >
                      <div
                        style={{ backgroundColor: currentBoard.darkSquare }}
                        className="rounded px-2 py-1.5 flex items-center justify-around"
                      >
                        <ChessPieceSvg type="k" color="w" className="w-7 h-7" designOverride={design} />
                        <ChessPieceSvg type="q" color="b" className="w-7 h-7" designOverride={design} />
                        <ChessPieceSvg type="n" color="w" className="w-7 h-7" designOverride={design} />
                      </div>
                      <div className="min-w-0">
                        <p className="font-headline text-label-md text-light-on-surface dark:text-dark-on-surface truncate">
                          {design.name}
                        </p>
                        <p className="font-body text-label-sm text-light-on-surface-variant dark:text-dark-on-surface-variant truncate">
                          {design.subtitle}
                        </p>
                      </div>
                    </button>
                  );
                })}
              </div>
            </div>
          )}

          {activeTab === 'boards' && (
            <div className="flex flex-col gap-gutter-sm">
              <p className="font-body text-label-sm text-light-on-surface-variant dark:text-dark-on-surface-variant">
                Select any of the 20 curated board materials and palettes for your arena, puzzles, and live streams.
              </p>
              <div
                role="radiogroup"
                aria-label="Chessboard themes"
                className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-gutter-xs"
              >
                {BOARD_THEMES.map((board) => {
                  const selected = currentBoard.id === board.id;
                  return (
                    <button
                      key={board.id}
                      type="button"
                      role="radio"
                      aria-checked={selected}
                      onClick={() => onUpdate({ boardThemeId: board.id })}
                      className={`p-2.5 rounded border text-left transition-colors flex flex-col gap-1.5 ${
                        selected
                          ? 'bg-light-surface-variant dark:bg-dark-surface-variant border-light-primary dark:border-dark-primary'
                          : 'bg-light-surface-container-low dark:bg-dark-surface-container border-light-outline-variant dark:border-dark-outline-variant hover:border-light-primary/60'
                      }`}
                    >
                      <div
                        style={{ backgroundColor: board.frameBg, borderColor: board.frameBorder }}
                        className="p-1 rounded border grid grid-cols-2 aspect-[2/1] overflow-hidden"
                      >
                        <div
                          style={{ backgroundColor: board.lightSquare }}
                          className="flex items-center justify-center"
                        >
                          <ChessPieceSvg type="r" color="w" className="w-5 h-5" designOverride={currentPiece} />
                        </div>
                        <div
                          style={{ backgroundColor: board.darkSquare }}
                          className="flex items-center justify-center"
                        >
                          <ChessPieceSvg type="n" color="b" className="w-5 h-5" designOverride={currentPiece} />
                        </div>
                      </div>
                      <div className="min-w-0">
                        <p className="font-headline text-label-md text-light-on-surface dark:text-dark-on-surface truncate">
                          {board.name}
                        </p>
                        <p className="font-body text-label-sm text-light-on-surface-variant dark:text-dark-on-surface-variant truncate">
                          {board.subtitle}
                        </p>
                      </div>
                    </button>
                  );
                })}
              </div>
            </div>
          )}
        </div>

        <footer className="px-gutter-lg py-gutter-md border-t border-light-outline-variant dark:border-dark-outline-variant bg-light-surface-container-low dark:bg-dark-surface-container flex items-center justify-between gap-gutter-sm shrink-0">
          <span className="font-body text-label-sm text-light-on-surface-variant dark:text-dark-on-surface-variant">
            Saved automatically to your arena profile
          </span>
          <button
            type="button"
            onClick={onClose}
            className="px-gutter-md py-gutter-xs min-h-[40px] rounded bg-light-primary text-light-on-primary font-body text-label-lg hover:bg-light-primary-container transition-colors"
          >
            Done
          </button>
        </footer>
      </div>
    </div>
  );
};
