import React, { createContext, useContext } from 'react';
import {
  BOARD_THEMES,
  BoardTheme,
  getBoardTheme,
  getPieceDesign,
  PIECE_DESIGNS,
  PieceDesign,
} from '../data/chessThemes';

interface ChessThemeContextValue {
  pieceDesign: PieceDesign;
  boardTheme: BoardTheme;
}

const ChessThemeContext = createContext<ChessThemeContextValue>({
  pieceDesign: PIECE_DESIGNS[0],
  boardTheme: BOARD_THEMES[0],
});

export const ChessThemeProvider: React.FC<{
  pieceDesignId?: string;
  boardThemeId?: string;
  children: React.ReactNode;
}> = ({ pieceDesignId, boardThemeId, children }) => {
  const pieceDesign = getPieceDesign(pieceDesignId);
  const boardTheme = getBoardTheme(boardThemeId);

  return (
    <ChessThemeContext.Provider value={{ pieceDesign, boardTheme }}>
      {children}
    </ChessThemeContext.Provider>
  );
};

export function useChessTheme(): ChessThemeContextValue {
  return useContext(ChessThemeContext);
}
