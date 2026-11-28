import React, { useState } from 'react';
import { Color, PieceSymbol } from 'chess.js';
import { isTopThreeReservedPiece } from '../data/matchData';
import { ChessPieceSvg } from './ChessPieceSvg';

const PIECE_NAMES: Record<PieceSymbol, string> = {
  k: 'King',
  q: 'Queen',
  r: 'Rook',
  b: 'Bishop',
  n: 'Knight',
  p: 'Pawn',
};

interface PlayerAvatarProps {
  src?: string;
  name: string;
  pieceLogo?: PieceSymbol;
  pieceColor?: Color;
  sizeClass?: string;
  roundedClass?: string;
  showOnline?: boolean;
  onlineLabel?: string;
}

export const PlayerAvatar: React.FC<PlayerAvatarProps> = ({
  src,
  name,
  pieceLogo,
  pieceColor,
  sizeClass = 'w-10 h-10',
  roundedClass = 'rounded',
  showOnline = true,
  onlineLabel,
}) => {
  const [imgFailed, setImgFailed] = useState(false);

  const initials = name
    .split(' ')
    .map((part) => part[0])
    .join('')
    .slice(0, 2)
    .toUpperCase();

  const isReservedTop3 = isTopThreeReservedPiece(pieceLogo);

  const badgeTone =
    pieceLogo === 'k'
      ? 'bg-amber-50 dark:bg-amber-950/50 border-amber-400/80 dark:border-amber-500/70'
      : pieceLogo === 'q'
      ? 'bg-slate-100 dark:bg-slate-800 border-slate-400 dark:border-slate-500'
      : pieceLogo === 'r'
      ? 'bg-blue-50 dark:bg-blue-950/50 border-blue-400/80 dark:border-blue-500/70'
      : 'bg-light-surface-container dark:bg-dark-surface-container border-light-outline-variant dark:border-dark-outline-variant';

  const effectiveColor: Color =
    pieceColor ?? (pieceLogo === 'k' ? 'w' : pieceLogo === 'q' ? 'b' : pieceLogo === 'r' ? 'w' : 'b');

  return (
    <div className="relative shrink-0">
      {pieceLogo ? (
        <div
          aria-label={`${name} (${PIECE_NAMES[pieceLogo]} emblem)`}
          title={`${name} · ${PIECE_NAMES[pieceLogo]}${isReservedTop3 ? ' (Reserved Top 3)' : ''}`}
          className={`${sizeClass} ${roundedClass} ${badgeTone} border flex items-center justify-center p-1`}
        >
          <ChessPieceSvg type={pieceLogo} color={effectiveColor} className="w-full h-full" />
        </div>
      ) : src && !imgFailed ? (
        <img
          src={src}
          alt={name}
          referrerPolicy="no-referrer"
          onError={() => setImgFailed(true)}
          className={`${sizeClass} ${roundedClass} object-cover border border-light-outline-variant dark:border-dark-outline-variant`}
        />
      ) : (
        <div
          aria-label={name}
          className={`${sizeClass} ${roundedClass} bg-light-surface-variant dark:bg-dark-surface-variant text-light-primary dark:text-dark-primary border border-light-outline-variant dark:border-dark-outline-variant flex items-center justify-center font-headline text-label-md font-semibold`}
        >
          {initials}
        </div>
      )}
      {showOnline && (
        <span
          role={onlineLabel ? 'status' : undefined}
          aria-label={onlineLabel}
          aria-hidden={onlineLabel ? undefined : true}
          className={`absolute ${
            roundedClass === 'rounded-full' ? 'bottom-0 right-0' : '-bottom-0.5 -right-0.5'
          } inline-block w-2.5 h-2.5 rounded-full bg-success ring-2 ring-light-surface-container-lowest dark:ring-dark-surface-container-lowest`}
        />
      )}
    </div>
  );
};
