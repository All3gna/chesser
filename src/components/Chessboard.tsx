import React, { useMemo, useState } from 'react';
import { Chess, Color, PieceSymbol, Square } from 'chess.js';
import { BoardTheme, getBoardTheme, PieceDesign } from '../data/chessThemes';
import { ChessPieceSvg } from './ChessPieceSvg';
import { useChessTheme } from './ChessThemeContext';

const FILES = ['a', 'b', 'c', 'd', 'e', 'f', 'g', 'h'] as const;

export interface ChessboardProps {
  fen: string;
  flipped?: boolean;
  interactive?: boolean;
  allowedColor?: Color | 'both';
  lastMove?: { from: string; to: string } | null;
  hintSquares?: string[];
  showCoordinates?: boolean;
  showLegalMoves?: boolean;
  autoQueen?: boolean;
  boardThemeOverride?: BoardTheme | string;
  pieceDesignOverride?: PieceDesign | string;
  onMove: (from: Square, to: Square, promotion?: PieceSymbol) => boolean;
}

export const Chessboard: React.FC<ChessboardProps> = ({
  fen,
  flipped = false,
  interactive = true,
  allowedColor = 'both',
  lastMove = null,
  hintSquares = [],
  showCoordinates = true,
  showLegalMoves = true,
  autoQueen = false,
  boardThemeOverride,
  pieceDesignOverride,
  onMove,
}) => {
  const { boardTheme: contextBoardTheme } = useChessTheme();
  const boardTheme =
    typeof boardThemeOverride === 'string'
      ? getBoardTheme(boardThemeOverride)
      : boardThemeOverride ?? contextBoardTheme;

  const [selectedSquare, setSelectedSquare] = useState<Square | null>(null);
  const [dragOrigin, setDragOrigin] = useState<Square | null>(null);
  const [pendingPromotion, setPendingPromotion] = useState<{
    from: Square;
    to: Square;
    color: Color;
  } | null>(null);

  const chess = useMemo(() => new Chess(fen), [fen]);
  const board = useMemo(() => chess.board(), [chess]);
  const turn = chess.turn();
  const inCheck = chess.inCheck();

  const legalTargets = useMemo(() => {
    const map = new Map<Square, { isCapture: boolean; isPromotion: boolean }>();
    if (!selectedSquare || !interactive) return map;
    const moves = chess.moves({ square: selectedSquare, verbose: true });
    for (const m of moves) {
      map.set(m.to, {
        isCapture: Boolean(m.captured) || m.flags.includes('e'),
        isPromotion: Boolean(m.promotion),
      });
    }
    return map;
  }, [chess, selectedSquare, interactive]);

  const canControlPiece = (pieceColor: Color): boolean => {
    if (!interactive) return false;
    if (allowedColor === 'both') return pieceColor === turn;
    return pieceColor === allowedColor && pieceColor === turn;
  };

  const attemptMove = (from: Square, to: Square) => {
    const moves = chess.moves({ square: from, verbose: true });
    const matching = moves.filter((m) => m.to === to);
    if (matching.length === 0) return false;

    const isPromotion = matching.some((m) => Boolean(m.promotion));
    if (isPromotion && !autoQueen) {
      const piece = chess.get(from);
      if (piece) {
        setPendingPromotion({ from, to, color: piece.color });
        return true;
      }
    }

    const success = onMove(from, to, isPromotion ? 'q' : undefined);
    if (success) {
      setSelectedSquare(null);
    }
    return success;
  };

  const handleSquareClick = (sq: Square, piece: { type: PieceSymbol; color: Color } | null) => {
    if (!interactive || pendingPromotion) return;

    if (selectedSquare) {
      if (selectedSquare === sq) {
        setSelectedSquare(null);
        return;
      }

      if (legalTargets.has(sq)) {
        attemptMove(selectedSquare, sq);
        return;
      }

      if (piece && canControlPiece(piece.color)) {
        setSelectedSquare(sq);
        return;
      }

      setSelectedSquare(null);
      return;
    }

    if (piece && canControlPiece(piece.color)) {
      setSelectedSquare(sq);
    }
  };

  const squares = [];
  for (let r = 0; r < 8; r++) {
    for (let c = 0; c < 8; c++) {
      const rowIdx = flipped ? 7 - r : r;
      const colIdx = flipped ? 7 - c : c;
      const sq = `${FILES[colIdx]}${8 - rowIdx}` as Square;
      const piece = board[rowIdx][colIdx];

      const isLight = (rowIdx + colIdx) % 2 === 0;
      const isLastMove = Boolean(lastMove && (lastMove.from === sq || lastMove.to === sq));
      const isSelected = selectedSquare === sq;
      const isHint = hintSquares.includes(sq);
      const isKingInCheck = Boolean(inCheck && piece && piece.type === 'k' && piece.color === turn);
      const targetInfo = legalTargets.get(sq);

      let squareBg = isLight ? boardTheme.lightSquare : boardTheme.darkSquare;
      if (isLastMove) squareBg = boardTheme.highlightSquare;
      if (isHint) squareBg = '#FCD34D';
      if (isSelected) squareBg = boardTheme.selectedSquare;
      if (isKingInCheck) squareBg = 'rgba(186, 26, 26, 0.72)';

      const coordTextColor =
        isLight || isLastMove || isHint
          ? boardTheme.lightCoordColor
          : boardTheme.darkCoordColor;

      const draggable = Boolean(piece && canControlPiece(piece.color));

      squares.push(
        <button
          key={sq}
          type="button"
          role="gridcell"
          aria-label={
            piece ? `${sq} ${piece.color === 'w' ? 'white' : 'black'} ${piece.type}` : sq
          }
          onClick={() => handleSquareClick(sq, piece)}
          onDragOver={(e) => {
            if (interactive) e.preventDefault();
          }}
          onDrop={(e) => {
            e.preventDefault();
            if (!interactive || !dragOrigin || dragOrigin === sq) return;
            attemptMove(dragOrigin, sq);
            setDragOrigin(null);
          }}
          style={{ backgroundColor: squareBg }}
          className="relative flex items-center justify-center aspect-square w-full transition-colors duration-75 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-inset focus-visible:ring-light-primary"
        >
          {showCoordinates && c === 0 && (
            <span
              style={{ color: coordTextColor }}
              className="absolute top-0.5 left-1 font-mono text-[10px] leading-none font-bold pointer-events-none"
            >
              {8 - rowIdx}
            </span>
          )}
          {showCoordinates && r === 7 && (
            <span
              style={{ color: coordTextColor }}
              className="absolute bottom-0.5 right-1 font-mono text-[10px] leading-none font-bold pointer-events-none"
            >
              {FILES[colIdx]}
            </span>
          )}

          {showLegalMoves && targetInfo && !piece && (
            <span
              className="w-3 h-3 rounded-full bg-black/25 pointer-events-none"
              aria-hidden="true"
            />
          )}
          {showLegalMoves && targetInfo && piece && (
            <span
              className="absolute inset-1 rounded-full border-[3px] border-black/30 pointer-events-none"
              aria-hidden="true"
            />
          )}

          {piece && (
            <span
              draggable={draggable}
              onDragStart={() => {
                if (draggable) {
                  setDragOrigin(sq);
                  setSelectedSquare(sq);
                }
              }}
              onDragEnd={() => setDragOrigin(null)}
              className={`w-full h-full flex items-center justify-center ${
                draggable ? 'cursor-grab active:cursor-grabbing' : 'cursor-default'
              }`}
            >
              <ChessPieceSvg
                type={piece.type}
                color={piece.color}
                designOverride={pieceDesignOverride}
              />
            </span>
          )}
        </button>
      );
    }
  }

  return (
    <div
      style={{
        backgroundColor: boardTheme.frameBg,
        borderColor: boardTheme.frameBorder,
      }}
      className="relative rounded-md p-gutter-xs border shadow-sm transition-colors"
    >
      <div
        role="grid"
        aria-label="Chessboard"
        className="grid grid-cols-8 aspect-square w-full rounded overflow-hidden select-none"
      >
        {squares}
      </div>

      {pendingPromotion && (
        <div
          role="dialog"
          aria-label="Choose promotion piece"
          className="absolute inset-0 bg-light-on-surface/40 backdrop-blur-[1px] rounded-md flex items-center justify-center z-20"
        >
          <div className="bg-light-surface-container-lowest dark:bg-dark-surface-container-low border border-light-outline-variant dark:border-dark-outline-variant rounded-md p-gutter-md shadow-lg flex flex-col items-center gap-gutter-sm">
            <p className="font-headline text-label-lg text-light-on-surface dark:text-dark-on-surface">
              Promote pawn to
            </p>
            <div className="flex items-center gap-gutter-xs">
              {(['q', 'r', 'b', 'n'] as PieceSymbol[]).map((promo) => (
                <button
                  key={promo}
                  type="button"
                  aria-label={`Promote to ${promo}`}
                  onClick={() => {
                    onMove(pendingPromotion.from, pendingPromotion.to, promo);
                    setPendingPromotion(null);
                    setSelectedSquare(null);
                  }}
                  className="w-14 h-14 rounded bg-light-surface-container-low dark:bg-dark-surface-container hover:bg-light-surface-variant dark:hover:bg-dark-surface-container-high border border-light-outline-variant dark:border-dark-outline-variant flex items-center justify-center transition-colors"
                >
                  <ChessPieceSvg
                    type={promo}
                    color={pendingPromotion.color}
                    className="w-10 h-10"
                    designOverride={pieceDesignOverride}
                  />
                </button>
              ))}
              <button
                type="button"
                aria-label="Cancel promotion"
                onClick={() => setPendingPromotion(null)}
                className="ml-1 px-2.5 py-2 rounded text-label-md text-light-on-surface-variant dark:text-dark-on-surface-variant hover:bg-light-surface-container dark:hover:bg-dark-surface-container-high"
              >
                Cancel
              </button>
            </div>
          </div>
        </div>
      )}
    </div>
  );
};
