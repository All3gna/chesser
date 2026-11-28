import React, { useId } from 'react';
import { Color, PieceSymbol } from 'chess.js';
import { getPieceDesign, PieceDesign } from '../data/chessThemes';
import { useChessTheme } from './ChessThemeContext';

interface ChessPieceSvgProps {
  type: PieceSymbol;
  color: Color;
  className?: string;
  designOverride?: PieceDesign | string;
}

export const ChessPieceSvg: React.FC<ChessPieceSvgProps> = ({
  type,
  color,
  className = 'chess-piece',
  designOverride,
}) => {
  const { pieceDesign: contextDesign } = useChessTheme();
  const design =
    typeof designOverride === 'string'
      ? getPieceDesign(designOverride)
      : designOverride ?? contextDesign;

  const reactUid = useId().replace(/:/g, '');
  const gradId = `piece-grad-${design.id}-${color}-${type}-${reactUid}`;

  const primary = color === 'w' ? design.whiteFill : design.blackFill;
  const secondary = color === 'w' ? design.whiteFillSecondary : design.blackFillSecondary;
  const stroke = color === 'w' ? design.whiteStroke : design.blackStroke;
  const detailStroke = color === 'w' ? design.whiteDetail : design.blackDetail;
  const accent = design.accentColor;

  const isRoyal = design.styleFamily === 'royal';
  const isNeo = design.styleFamily === 'neo';
  const isCalligraphy = design.styleFamily === 'calligraphy';

  const strokeWidth = isCalligraphy ? 1.25 : isNeo ? 1.45 : 1.55;
  const fillUrl = isNeo ? primary : `url(#${gradId})`;

  return (
    <svg
      viewBox="0 0 45 45"
      className={className}
      fill={fillUrl}
      stroke={stroke}
      strokeWidth={strokeWidth}
      strokeLinecap="round"
      strokeLinejoin="round"
      style={{
        filter:
          color === 'w'
            ? 'drop-shadow(0 1.5px 1.8px rgba(0,0,0,0.22))'
            : 'drop-shadow(0 1.5px 2px rgba(0,0,0,0.34))',
      }}
      aria-hidden="true"
    >
      <defs>
        <linearGradient id={gradId} x1="15%" y1="10%" x2="88%" y2="92%">
          <stop offset="0%" stopColor={primary} />
          <stop offset="100%" stopColor={secondary} />
        </linearGradient>
      </defs>

      {type === 'p' && (
        <g>
          {/* Sculpted Staunton Pawn */}
          <circle cx="22.5" cy="12.5" r={isNeo ? 4.3 : 4.1} />
          <path d="M17.2 18.2c1.6-1.1 9-1.1 10.6 0-1.1 1.4-1.3 2.5-.5 4.2 1.8 3.1 4.9 6.6 5.4 12.6H12.3c.5-6 3.6-9.5 5.4-12.6.8-1.7.6-2.8-.5-4.2z" />
          <rect x="10.5" y="35" width="24" height="4" rx={isNeo ? 1 : 1.8} />
          {!isNeo && (
            <path
              d="M17.5 18.8h10M13.5 34.5h18"
              fill="none"
              stroke={isRoyal ? accent : detailStroke}
              strokeWidth={1.15}
            />
          )}
          {isCalligraphy && (
            <path d="M22.5 19.5c-1.5 4.2-3.3 8.5-4.4 13.8" fill="none" stroke={detailStroke} strokeWidth={0.95} opacity={0.55} />
          )}
        </g>
      )}

      {type === 'r' && (
        <g>
          {/* Battlemented Tower Rook */}
          <path d="M11 14V8.5h4.2v2.4h4.8V8.5h5v2.4h4.8V8.5H34V14l-2.6 2.8H13.6L11 14z" />
          <path d="M14 16.8h17l1.2 14.5H12.8L14 16.8z" />
          <path d="M11 31.3h23l1.3 3.7H9.7l1.3-3.7z" />
          <rect x="9" y="35" width="27" height="4" rx={isNeo ? 1 : 1.5} />
          {!isNeo && (
            <g fill="none" stroke={isRoyal ? accent : detailStroke} strokeWidth={1.15}>
              <path d="M12.2 14h20.6" />
              <path d="M13.5 31.3h18" />
              <path d="M15.8 20.5h13.4M15.4 24.5h14.2" opacity={isCalligraphy ? 0.85 : 0.45} />
            </g>
          )}
        </g>
      )}

      {type === 'n' && (
        <g>
          {/* Refined Staunton Knight with Sculpted Mane & Pedestal */}
          <path d="M21.8 9.2c9.8 1.1 15.7 8.4 14.9 25.8H13.6c.4-7.8 8.3-6.4 7.7-16.8" />
          <path d="M22.6 17.5c.3 2.7-4.8 6.4-7.3 7.9-2.5 1.5-2.9 3.6-4.7 3.4-1.1-.1-.9-2.1-2-2.2-1.1-.1-1.9 1.3-2.6.8-.9-.6-.8-2.6 0-4.3 1.4-2.8 4.4-8.3 5.7-10.3.7-1.1 1.6-2 1.6-3.2 0-.8-.5-1.7-.4-2.4.8-.6 2.4 1.3 2.9 1.9l1.8-.3s.6-2.1 2.2-2.8c1 .1 1.2 2.4 1.2 2.4" />
          <rect x="9.8" y="35" width="25.4" height="4" rx={isNeo ? 1 : 1.6} />
          <circle cx="14.7" cy="14.5" r="0.95" fill={detailStroke} stroke="none" />
          <path d="M9.6 25.3c.6-.2 1.1-.6 1.5-1.1" fill="none" stroke={detailStroke} strokeWidth={1.1} />
          {!isNeo && (
            <path
              d="M27.8 12.2c3.8 3.6 5.6 10.1 5.3 19.6M13.2 35h18.6"
              fill="none"
              stroke={isRoyal ? accent : detailStroke}
              strokeWidth={1.1}
              opacity={isRoyal ? 0.9 : 0.55}
            />
          )}
        </g>
      )}

      {type === 'b' && (
        <g>
          {/* Sculpted Mitre Bishop */}
          <circle cx="22.5" cy="7.5" r="2.2" fill={isRoyal ? accent : fillUrl} />
          <path d="M15.4 29.8c-1.8-1.4-2.9-3.6-2.7-6.3.4-5.7 5-10.8 9.8-13.5 4.8 2.7 9.4 7.8 9.8 13.5.2 2.7-.9 4.9-2.7 6.3H15.4z" />
          <path d="M13 29.8h19l1.4 3.5c-4.2-1.1-8.1-.1-10.9 1.2-2.8-1.3-6.7-2.3-10.9-1.2l1.4-3.5z" />
          <path d="M8.5 36.2c3.5-.9 10.1.5 14-1.7 3.9 2.2 10.5.8 14 1.7.8.3 1.4 1.2.4 2-1.2.7-2.6.6-4.1.2-3.5-.9-7.1.3-10.3-.9-3.2 1.2-6.8 0-10.3.9-1.5.4-2.9.5-4.1-.2-1-.8-.4-1.7.4-2z" />
          {!isNeo && (
            <g fill="none" stroke={isRoyal ? accent : detailStroke} strokeWidth={1.2}>
              <path d="M22.5 15.2v5.4M19.8 17.9h5.4" />
              <path d="M15.8 29.8h13.4" />
            </g>
          )}
          {isNeo && (
            <path d="M25.5 13.5l-5.6 5.6" fill="none" stroke={detailStroke} strokeWidth={1.4} />
          )}
        </g>
      )}

      {type === 'q' && (
        <g>
          {/* Regal 5-Point Coronet Queen */}
          <circle cx="6.8" cy="12.2" r="2.1" fill={isRoyal ? accent : fillUrl} />
          <circle cx="14.2" cy="9.2" r="2.1" fill={isRoyal ? accent : fillUrl} />
          <circle cx="22.5" cy="7.8" r="2.3" fill={isRoyal ? accent : fillUrl} />
          <circle cx="30.8" cy="9.2" r="2.1" fill={isRoyal ? accent : fillUrl} />
          <circle cx="38.2" cy="12.2" r="2.1" fill={isRoyal ? accent : fillUrl} />
          <path d="M9.8 26.8c8.1-1.3 17.3-1.3 25.4 0l2.7-12.6-6.9 9.7-.3-12.5-5.6 11.6-2.6-13-2.6 13-5.6-11.6-.3 12.5-6.9-9.7 2.7 12.6z" />
          <path d="M9.8 26.8c-.2 1.8 1.2 2.4 2 4 .5 1.1.4 2.2-.3 3.4l-1 1.8c7.2 1.6 16.8 1.6 24 0l-1-1.8c-.7-1.2-.8-2.3-.3-3.4.8-1.6 2.2-2.2 2-4-8.1-1.3-17.3-1.3-25.4 0z" />
          <path d="M10.5 36.2c7.5 2 16.5 2 24 0l1.1 2.4c-8.3 2-17.9 2-26.2 0l1.1-2.4z" />
          {!isNeo && (
            <path
              d="M11.6 30.2c6.8-1 15-1 21.8 0M11.8 33.8c6.7-1 14.7-1 21.4 0"
              fill="none"
              stroke={isRoyal ? accent : detailStroke}
              strokeWidth={1.15}
            />
          )}
        </g>
      )}

      {type === 'k' && (
        <g>
          {/* Sovereign Cross-Finial King */}
          <path
            d="M22.5 11.4V5.2M19.4 7.8h6.2"
            fill="none"
            stroke={isRoyal ? accent : stroke}
            strokeWidth={isRoyal ? 2.1 : 1.9}
          />
          <path d="M22.5 24.5s4.2-6.8 2.8-9.8c0 0-1-2.5-2.8-2.5s-2.8 2.5-2.8 2.5c-1.4 3 2.8 9.8 2.8 9.8" />
          <path d="M11.5 36.8c6.1 2.8 15.9 2.8 22 0v-6.3s8.6-4.4 5.7-10.2c-3.8-6.2-13.1-3.3-16.7 3.8v2.6-2.6c-3.6-7.1-12.9-10-16.7-3.8-2.9 5.8 5.7 10.2 5.7 10.2v6.3z" />
          {!isNeo && (
            <path
              d="M11.6 30.4c5.8-2.4 16-2.4 21.8 0M11.6 33.6c5.8-2.4 16-2.4 21.8 0M11.6 36.8c5.8-2.4 16-2.4 21.8 0"
              fill="none"
              stroke={isRoyal ? accent : detailStroke}
              strokeWidth={1.15}
            />
          )}
          {isCalligraphy && (
            <path d="M22.5 14.5v10" fill="none" stroke={detailStroke} strokeWidth={0.95} opacity={0.55} />
          )}
        </g>
      )}
    </svg>
  );
};
