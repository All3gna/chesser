import React, { useEffect, useMemo, useRef, useState } from 'react';
import { Chess, Color, PieceSymbol, Square } from 'chess.js';
import {
  AVATARS,
  isAll3gnaBot,
  OpponentCategory,
  OPPONENTS,
  PlayerProfile,
  QGD_INITIAL_MOVES,
  QGD_PRE_18_FEN,
  TIME_CONTROLS,
  TimeControl,
} from '../data/matchData';
import { PastMatchRecord } from '../data/matchHistoryData';
import { computeCapturedMaterial, evaluateBoardCp, pickBestMove } from '../engine/chessBot';
import { formatMatchClock, isUrgentClock } from '../utils/clock';
import { playChessSound } from '../utils/sound';
import { Chessboard } from './Chessboard';
import { EngineAnalysisDropdown } from './EngineAnalysisDropdown';
import { LivePvpArena } from './LivePvpArena';
import { PlayerAvatar } from './PlayerAvatar';
import { AppSettings } from './SettingsModal';

interface MoveSnapshot {
  moveNumber: number;
  color: 'w' | 'b';
  san: string;
  from: string;
  to: string;
  fen: string;
}

interface ChatMessage {
  id: string;
  sender: string;
  isUser: boolean;
  text: string;
}

interface LiveMatchArenaProps {
  settings: AppSettings;
  onToggleSound: () => void;
  userRating: number;
  onUpdateRating: (
    delta: number,
    meta?: { opponent: string; result: 'Win' | 'Draw' | 'Loss'; timeControl: string }
  ) => void;
  onRecordMatch?: (record: Omit<PastMatchRecord, 'id' | 'date' | 'ratingAfter'>) => void;
  selectedOpponentOverride?: {
    profile: PlayerProfile;
    rated?: boolean;
    timeControl?: TimeControl;
    color?: Color;
  } | null;
  initialFenOverride?: { fen: string; title: string; eco: string } | null;
  onConsumeOverrides?: () => void;
  initialJoinCode?: string | null;
  onConsumeJoinCode?: () => void;
}

function buildInitialQgdMatch(): {
  snapshots: MoveSnapshot[];
  liveFen: string;
  startingFen: string;
} {
  const chess = new Chess(QGD_PRE_18_FEN);
  const snapshots: MoveSnapshot[] = [];

  for (const san of QGD_INITIAL_MOVES) {
    const moveNumber = chess.moveNumber();
    const color = chess.turn();
    const res = chess.move(san);
    if (res) {
      snapshots.push({
        moveNumber,
        color,
        san: res.san,
        from: res.from,
        to: res.to,
        fen: chess.fen(),
      });
    }
  }

  return {
    snapshots,
    liveFen: chess.fen(),
    startingFen: QGD_PRE_18_FEN,
  };
}

function computeEloStakes(userRating: number, oppRating: number): { win: number; draw: number; loss: number } {
  const expected = 1 / (1 + Math.pow(10, (oppRating - userRating) / 400));
  const k = 16;
  const win = Math.max(1, Math.round(k * (1 - expected)));
  const draw = Math.round(k * (0.5 - expected));
  const loss = Math.min(-1, Math.round(k * (0 - expected)));
  return { win, draw, loss };
}

const OPPONENT_FILTER_TABS: Array<{ id: 'all' | OpponentCategory; label: string }> = [
  { id: 'all', label: 'All' },
  { id: 'best_engines', label: 'Best Engines' },
  { id: 'beta_engines', label: 'Beta Engines' },
  { id: 'titled_masters', label: 'Grandmasters' },
  { id: 'club_players', label: 'Club' },
  { id: 'beginners_unrated', label: 'Beginner / Unrated' },
];

export const LiveMatchArena: React.FC<LiveMatchArenaProps> = ({
  settings,
  onToggleSound,
  userRating,
  onUpdateRating,
  onRecordMatch,
  selectedOpponentOverride,
  initialFenOverride,
  onConsumeOverrides,
  initialJoinCode,
  onConsumeJoinCode,
}) => {
  const initialData = useMemo(() => buildInitialQgdMatch(), []);
  const [arenaMode, setArenaMode] = useState<'bots' | 'live_pvp'>(() =>
    initialJoinCode ? 'live_pvp' : 'bots'
  );

  const [opponent, setOpponent] = useState<PlayerProfile>(OPPONENTS[0]);
  const [userColor, setUserColor] = useState<Color>('w');
  const [isRated, setIsRated] = useState<boolean>(true);
  const [timeControl, setTimeControl] = useState<TimeControl>(TIME_CONTROLS[1]); // 3|2 Blitz
  const [openingTitle, setOpeningTitle] = useState<string>("Queen's Gambit Declined");
  const [openingEco, setOpeningEco] = useState<string>('ECO D37 · Orthodox');

  const [startingFen, setStartingFen] = useState<string>(initialData.startingFen);
  const [snapshots, setSnapshots] = useState<MoveSnapshot[]>(initialData.snapshots);
  const [liveFen, setLiveFen] = useState<string>(initialData.liveFen);
  const [viewIndex, setViewIndex] = useState<number>(initialData.snapshots.length - 1);

  const [flipped, setFlipped] = useState<boolean>(false);
  const [activeTab, setActiveTab] = useState<'moves' | 'chat' | 'info'>('moves');

  // Clocks in milliseconds — real-time synced via Date.now() delta
  const [whiteClockMs, setWhiteClockMs] = useState<number>(134_600);
  const [blackClockMs, setBlackClockMs] = useState<number>(108_400);
  const [clockRunning, setClockRunning] = useState<boolean>(false);
  const whiteClockRef = useRef<number>(134_600);
  const blackClockRef = useRef<number>(108_400);
  const lastClockTickRef = useRef<number>(Date.now());

  const [gameResult, setGameResult] = useState<{
    score: string;
    headline: string;
    reason: string;
    ratingDelta: number;
  } | null>(null);

  const [confirmResign, setConfirmResign] = useState<boolean>(false);
  const [showNewMatchModal, setShowNewMatchModal] = useState<boolean>(false);
  const [pendingNewTc, setPendingNewTc] = useState<TimeControl>(TIME_CONTROLS[1]);
  const [pendingNewOpp, setPendingNewOpp] = useState<PlayerProfile>(OPPONENTS[0]);
  const [pendingUserColor, setPendingUserColor] = useState<'w' | 'b' | 'random'>('w');
  const [pendingRated, setPendingRated] = useState<boolean>(true);
  const [oppCategoryFilter, setOppCategoryFilter] = useState<'all' | OpponentCategory>('all');
  const [pgnCopied, setPgnCopied] = useState<boolean>(false);

  const [chatMessages, setChatMessages] = useState<ChatMessage[]>([
    { id: 'c1', sender: 'Marcus Chen', isUser: false, text: 'Good luck, have fun!' },
    { id: 'c2', sender: 'Elena Vance', isUser: true, text: 'You too, sharp c5 push coming up.' },
  ]);
  const [chatInput, setChatInput] = useState<string>('');

  const moveTableContainerRef = useRef<HTMLDivElement | null>(null);
  const botTimeoutRef = useRef<number | null>(null);
  const recordedMatchRef = useRef<boolean>(false);

  const stakes = useMemo(
    () =>
      isRated
        ? computeEloStakes(userRating, opponent.rating)
        : { win: 0, draw: 0, loss: 0 },
    [isRated, userRating, opponent.rating]
  );

  const startFreshMatch = (
    nextOpp: PlayerProfile,
    nextTc: TimeControl,
    options?: {
      rated?: boolean;
      color?: Color;
      customStart?: { fen: string; title: string; eco: string };
    }
  ) => {
    if (botTimeoutRef.current) {
      window.clearTimeout(botTimeoutRef.current);
      botTimeoutRef.current = null;
    }

    const chosenColor = options?.color ?? 'w';
    const nextRated = options?.rated ?? !nextOpp.isUnratedDefault;
    const startFen = options?.customStart ? options.customStart.fen : new Chess().fen();

    setOpponent(nextOpp);
    setUserColor(chosenColor);
    setFlipped(chosenColor === 'b');
    setIsRated(nextRated);
    setTimeControl(nextTc);
    setOpeningTitle(
      options?.customStart
        ? options.customStart.title
        : nextOpp.category === 'best_engines' || nextOpp.category === 'beta_engines'
        ? `Engine Challenge · ${nextOpp.name}`
        : nextRated
        ? 'Standard Rated Match'
        : 'Unrated Casual Match'
    );
    setOpeningEco(options?.customStart ? options.customStart.eco : 'ECO A00 · Starting Position');
    setStartingFen(startFen);
    setSnapshots([]);
    setLiveFen(startFen);
    setViewIndex(-1);
    setWhiteClockMs(nextTc.initialMs);
    setBlackClockMs(nextTc.initialMs);
    whiteClockRef.current = nextTc.initialMs;
    blackClockRef.current = nextTc.initialMs;
    lastClockTickRef.current = Date.now();
    setClockRunning(false);
    setGameResult(null);
    setConfirmResign(false);
    setShowNewMatchModal(false);
    recordedMatchRef.current = false;
    setChatMessages([
      {
        id: `greet-${Date.now()}`,
        sender: nextOpp.name,
        isUser: false,
        text: nextRated
          ? `Ready for a rated ${nextTc.label} match (${nextOpp.rating}). Good luck!`
          : `Unrated ${nextTc.label} sparring ready — experiment freely!`,
      },
    ]);
  };

  useEffect(() => {
    if (initialJoinCode) {
      setArenaMode('live_pvp');
    }
  }, [initialJoinCode]);

  useEffect(() => {
    if (selectedOpponentOverride) {
      setArenaMode('bots');
      startFreshMatch(
        selectedOpponentOverride.profile,
        selectedOpponentOverride.timeControl ?? timeControl,
        {
          rated:
            selectedOpponentOverride.rated ??
            !selectedOpponentOverride.profile.isUnratedDefault,
          color: selectedOpponentOverride.color ?? 'w',
        }
      );
      onConsumeOverrides?.();
    } else if (initialFenOverride) {
      setArenaMode('bots');
      startFreshMatch(opponent, timeControl, {
        rated: isRated,
        color: 'w',
        customStart: initialFenOverride,
      });
      onConsumeOverrides?.();
    }
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [selectedOpponentOverride, initialFenOverride]);

  const liveChess = useMemo(() => new Chess(liveFen), [liveFen]);
  const liveTurn = liveChess.turn();
  const botColor: Color = userColor === 'w' ? 'b' : 'w';

  useEffect(() => {
    if (moveTableContainerRef.current) {
      moveTableContainerRef.current.scrollTop = moveTableContainerRef.current.scrollHeight;
    }
  }, [snapshots.length]);

  useEffect(() => {
    if (arenaMode !== 'bots' || !clockRunning || gameResult) return;

    lastClockTickRef.current = Date.now();
    const interval = window.setInterval(() => {
      const now = Date.now();
      const elapsed = Math.max(0, now - lastClockTickRef.current);
      lastClockTickRef.current = now;

      if (liveTurn === 'w') {
        const nextMs = Math.max(0, whiteClockRef.current - elapsed);
        whiteClockRef.current = nextMs;
        setWhiteClockMs(nextMs);
        if (nextMs <= 0) {
          setClockRunning(false);
          const userWon = userColor === 'b';
          const delta = isRated ? (userWon ? stakes.win : stakes.loss) : 0;
          setGameResult({
            score: '0–1',
            headline: userWon ? 'Elena Vance wins on time' : `${opponent.name} wins on time`,
            reason: 'White flagged in time scramble',
            ratingDelta: delta,
          });
          if (delta !== 0) {
            onUpdateRating(delta, {
              opponent: opponent.name,
              result: userWon ? 'Win' : 'Loss',
              timeControl: timeControl.label,
            });
          }
          playChessSound('gameover', settings.soundEnabled);
        }
      } else {
        const nextMs = Math.max(0, blackClockRef.current - elapsed);
        blackClockRef.current = nextMs;
        setBlackClockMs(nextMs);
        if (nextMs <= 0) {
          setClockRunning(false);
          const userWon = userColor === 'w';
          const delta = isRated ? (userWon ? stakes.win : stakes.loss) : 0;
          setGameResult({
            score: '1–0',
            headline: userWon ? 'Elena Vance wins on time' : `${opponent.name} wins on time`,
            reason: 'Black flagged in time scramble',
            ratingDelta: delta,
          });
          if (delta !== 0) {
            onUpdateRating(delta, {
              opponent: opponent.name,
              result: userWon ? 'Win' : 'Loss',
              timeControl: timeControl.label,
            });
          }
          playChessSound('gameover', settings.soundEnabled);
        }
      }
    }, 50);

    return () => window.clearInterval(interval);
  }, [
    arenaMode,
    clockRunning,
    gameResult,
    liveTurn,
    userColor,
    isRated,
    stakes.win,
    stakes.loss,
    opponent.name,
    timeControl.label,
    onUpdateRating,
    settings.soundEnabled,
  ]);

  useEffect(() => {
    return () => {
      if (botTimeoutRef.current) {
        window.clearTimeout(botTimeoutRef.current);
      }
    };
  }, []);

  const emitCompletedMatch = (
    result: 'Win' | 'Draw' | 'Loss',
    score: '1–0' | '0–1' | '½–½',
    reason: string,
    ratingDelta: number,
    movesOverride?: string[]
  ) => {
    if (recordedMatchRef.current || !onRecordMatch) return;
    recordedMatchRef.current = true;
    const moves = movesOverride ?? snapshots.map((s) => s.san);
    onRecordMatch({
      opponent: opponent.name,
      opponentRating: opponent.rating,
      userColor,
      result,
      score,
      reason,
      timeControl: timeControl.label,
      rated: isRated,
      ratingDelta,
      opening: `${openingTitle} · ${openingEco.replace(/^ECO\s+/i, '').split('·')[0].trim()}`,
      initialFen: startingFen,
      moves,
    });
  };

  const checkAndHandleGameOver = (chess: Chess, movesOverride?: string[]): boolean => {
    if (!chess.isGameOver()) return false;
    setClockRunning(false);

    if (chess.isCheckmate()) {
      const whiteWon = chess.turn() === 'b';
      const userWon = (whiteWon && userColor === 'w') || (!whiteWon && userColor === 'b');
      const delta = isRated ? (userWon ? stakes.win : stakes.loss) : 0;
      const score = whiteWon ? '1–0' : '0–1';
      setGameResult({
        score,
        headline: userWon ? 'Elena Vance wins by checkmate' : `${opponent.name} wins by checkmate`,
        reason: 'Checkmate',
        ratingDelta: delta,
      });
      if (delta !== 0) {
        onUpdateRating(delta, {
          opponent: opponent.name,
          result: userWon ? 'Win' : 'Loss',
          timeControl: timeControl.label,
        });
      }
      emitCompletedMatch(userWon ? 'Win' : 'Loss', score, 'Checkmate', delta, movesOverride);
    } else {
      const delta = isRated ? stakes.draw : 0;
      const reason = chess.isStalemate()
        ? 'Stalemate'
        : chess.isThreefoldRepetition()
        ? 'Threefold repetition'
        : chess.isInsufficientMaterial()
        ? 'Insufficient material'
        : 'Draw by 50-move rule';
      setGameResult({
        score: '½–½',
        headline: 'Match drawn',
        reason,
        ratingDelta: delta,
      });
      if (delta !== 0) {
        onUpdateRating(delta, {
          opponent: opponent.name,
          result: 'Draw',
          timeControl: timeControl.label,
        });
      }
      emitCompletedMatch('Draw', '½–½', reason, delta, movesOverride);
    }

    playChessSound('gameover', settings.soundEnabled);
    return true;
  };

  // Bot turn execution when it's botColor's turn (snappy real-time response)
  useEffect(() => {
    if (arenaMode !== 'bots' || gameResult || liveTurn !== botColor) return;

    const thinkDelay = 95 + opponent.botDepth * 30;
    botTimeoutRef.current = window.setTimeout(() => {
      const chosen = pickBestMove(liveFen, {
        depth: opponent.botDepth,
        rating: opponent.rating,
        style: opponent.engineStyle,
      });
      if (!chosen) return;

      const nextChess = new Chess(liveFen);
      const moveNumber = nextChess.moveNumber();
      const res = nextChess.move(chosen);
      if (!res) return;

      const nextSnap: MoveSnapshot = {
        moveNumber,
        color: botColor,
        san: res.san,
        from: res.from,
        to: res.to,
        fen: nextChess.fen(),
      };

      const now = Date.now();
      const elapsed = clockRunning ? Math.max(0, now - lastClockTickRef.current) : 0;
      lastClockTickRef.current = now;

      setSnapshots((prev) => {
        const updated = [...prev, nextSnap];
        setViewIndex(updated.length - 1);
        return updated;
      });
      setLiveFen(nextChess.fen());
      if (botColor === 'w') {
        const nextWhite = Math.max(0, whiteClockRef.current - elapsed) + timeControl.incrementMs;
        whiteClockRef.current = nextWhite;
        setWhiteClockMs(nextWhite);
      } else {
        const nextBlack = Math.max(0, blackClockRef.current - elapsed) + timeControl.incrementMs;
        blackClockRef.current = nextBlack;
        setBlackClockMs(nextBlack);
      }

      if (nextChess.inCheck()) {
        playChessSound('check', settings.soundEnabled);
      } else if (res.flags.includes('k') || res.flags.includes('q')) {
        playChessSound('castle', settings.soundEnabled);
      } else if (res.captured) {
        playChessSound('capture', settings.soundEnabled);
      } else {
        playChessSound('move', settings.soundEnabled);
      }

      const nextMoves = [...snapshots.map((s) => s.san), nextSnap.san];
      checkAndHandleGameOver(nextChess, nextMoves);
    }, thinkDelay);

    return () => {
      if (botTimeoutRef.current) {
        window.clearTimeout(botTimeoutRef.current);
        botTimeoutRef.current = null;
      }
    };
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [arenaMode, liveFen, liveTurn, botColor, gameResult, opponent.botDepth, opponent.rating, opponent.engineStyle, timeControl.incrementMs]);

  const handlePlayerMove = (from: Square, to: Square, promotion?: PieceSymbol): boolean => {
    if (gameResult) return false;
    if (viewIndex !== snapshots.length - 1) {
      setViewIndex(snapshots.length - 1);
      return false;
    }
    if (liveTurn !== userColor) return false;

    const nextChess = new Chess(liveFen);
    const moveNumber = nextChess.moveNumber();

    try {
      const res = nextChess.move({ from, to, promotion });
      if (!res) return false;

      const nextSnap: MoveSnapshot = {
        moveNumber,
        color: userColor,
        san: res.san,
        from: res.from,
        to: res.to,
        fen: nextChess.fen(),
      };

      const now = Date.now();
      const elapsed = clockRunning ? Math.max(0, now - lastClockTickRef.current) : 0;
      lastClockTickRef.current = now;

      setSnapshots((prev) => {
        const updated = [...prev, nextSnap];
        setViewIndex(updated.length - 1);
        return updated;
      });
      setLiveFen(nextChess.fen());
      setClockRunning(true);
      if (userColor === 'w') {
        const nextWhite = Math.max(0, whiteClockRef.current - elapsed) + timeControl.incrementMs;
        whiteClockRef.current = nextWhite;
        setWhiteClockMs(nextWhite);
      } else {
        const nextBlack = Math.max(0, blackClockRef.current - elapsed) + timeControl.incrementMs;
        blackClockRef.current = nextBlack;
        setBlackClockMs(nextBlack);
      }
      setConfirmResign(false);

      if (nextChess.inCheck()) {
        playChessSound('check', settings.soundEnabled);
      } else if (res.flags.includes('k') || res.flags.includes('q')) {
        playChessSound('castle', settings.soundEnabled);
      } else if (res.captured) {
        playChessSound('capture', settings.soundEnabled);
      } else {
        playChessSound('move', settings.soundEnabled);
      }

      const nextMoves = [...snapshots.map((s) => s.san), nextSnap.san];
      checkAndHandleGameOver(nextChess, nextMoves);
      return true;
    } catch {
      return false;
    }
  };

  const handleOfferDraw = () => {
    if (gameResult) return;
    const evalCp = evaluateBoardCp(liveChess);
    const userEval = userColor === 'w' ? evalCp : -evalCp;
    if (userEval >= -50 || opponent.isUnratedDefault) {
      setClockRunning(false);
      const delta = isRated ? stakes.draw : 0;
      setGameResult({
        score: '½–½',
        headline: 'Draw agreed',
        reason: `${opponent.name} accepted your draw offer`,
        ratingDelta: delta,
      });
      if (delta !== 0) {
        onUpdateRating(delta, {
          opponent: opponent.name,
          result: 'Draw',
          timeControl: timeControl.label,
        });
      }
      emitCompletedMatch('Draw', '½–½', 'Draw agreed', delta);
      setChatMessages((prev) => [
        ...prev,
        {
          id: `draw-${Date.now()}`,
          sender: opponent.name,
          isUser: false,
          text: 'Well played — I accept the draw.',
        },
      ]);
      playChessSound('gameover', settings.soundEnabled);
    } else {
      setChatMessages((prev) => [
        ...prev,
        {
          id: `draw-dec-${Date.now()}`,
          sender: opponent.name,
          isUser: false,
          text: 'Thanks for the offer, but my position looks promising — let’s play on.',
        },
      ]);
      setActiveTab('chat');
    }
  };

  const handleConfirmResign = () => {
    if (gameResult) return;
    setClockRunning(false);
    setConfirmResign(false);
    const delta = isRated ? stakes.loss : 0;
    setGameResult({
      score: userColor === 'w' ? '0–1' : '1–0',
      headline: `${opponent.name} wins by resignation`,
      reason: `${userColor === 'w' ? 'White' : 'Black'} resigned`,
      ratingDelta: delta,
    });
    if (delta !== 0) {
      onUpdateRating(delta, {
        opponent: opponent.name,
        result: 'Loss',
        timeControl: timeControl.label,
      });
    }
    emitCompletedMatch(
      'Loss',
      userColor === 'w' ? '0–1' : '1–0',
      'Resignation',
      delta
    );
    playChessSound('gameover', settings.soundEnabled);
  };

  const handleSendChat = (e: React.FormEvent) => {
    e.preventDefault();
    const trimmed = chatInput.trim();
    if (!trimmed) return;
    setChatMessages((prev) => [
      ...prev,
      { id: `u-${Date.now()}`, sender: 'Elena Vance', isUser: true, text: trimmed },
    ]);
    setChatInput('');
  };

  const displayedFen = viewIndex >= 0 && snapshots[viewIndex] ? snapshots[viewIndex].fen : startingFen;
  const displayedLastMove =
    viewIndex >= 0 && snapshots[viewIndex]
      ? { from: snapshots[viewIndex].from, to: snapshots[viewIndex].to }
      : null;

  const isViewingLive = viewIndex === snapshots.length - 1;
  const capturedSummary = useMemo(() => computeCapturedMaterial(displayedFen), [displayedFen]);

  const moveRows = useMemo(() => {
    const rows: Array<{
      moveNumber: number;
      white?: { san: string; index: number };
      black?: { san: string; index: number };
    }> = [];

    snapshots.forEach((snap, idx) => {
      if (snap.color === 'w') {
        rows.push({
          moveNumber: snap.moveNumber,
          white: { san: snap.san, index: idx },
        });
      } else {
        const lastRow = rows[rows.length - 1];
        if (lastRow && lastRow.moveNumber === snap.moveNumber && !lastRow.black) {
          lastRow.black = { san: snap.san, index: idx };
        } else {
          rows.push({
            moveNumber: snap.moveNumber,
            black: { san: snap.san, index: idx },
          });
        }
      }
    });
    return rows;
  }, [snapshots]);

  const handleCopyPgn = () => {
    const pgnText = moveRows
      .map(
        (r) =>
          `${r.moveNumber}. ${r.white ? r.white.san : '...'} ${r.black ? r.black.san : ''}`.trim()
      )
      .join(' ');
    navigator.clipboard?.writeText(pgnText).catch(() => {});
    setPgnCopied(true);
    window.setTimeout(() => setPgnCopied(false), 1800);
  };

  const filteredOpponents = useMemo(() => {
    if (oppCategoryFilter === 'all') return OPPONENTS;
    return OPPONENTS.filter((o) => o.category === oppCategoryFilter);
  }, [oppCategoryFilter]);

  const renderPlayerBar = (side: 'w' | 'b') => {
    const isWhite = side === 'w';
    const isUser = side === userColor;
    const isTurn = !gameResult && liveTurn === side;
    const clockMs = isWhite ? whiteClockMs : blackClockMs;
    const capturedList = isWhite
      ? capturedSummary.whiteCapturedSymbols
      : capturedSummary.blackCapturedSymbols;
    const adv = isWhite ? capturedSummary.advantageWhite : -capturedSummary.advantageWhite;

    const name = isUser ? 'Elena Vance' : opponent.name;
    const titlePrefix = !isUser && opponent.title ? `${opponent.title} ` : '';
    const ratingDisplay = isUser
      ? userRating.toLocaleString()
      : opponent.isUnratedDefault
      ? 'Unrated'
      : opponent.rating.toLocaleString();
    const country = isUser ? 'US' : opponent.country;
    const avatar = isUser ? AVATARS.elena : opponent.avatar;

    return (
      <div
        className={`flex items-center justify-between gap-gutter-md px-gutter-md py-gutter-sm rounded-md bg-light-surface-container-lowest dark:bg-dark-surface-container-low border transition-colors ${
          isTurn
            ? 'border-light-primary dark:border-dark-primary'
            : 'border-light-outline-variant dark:border-dark-outline-variant'
        }`}
      >
        <div className="flex items-center gap-gutter-sm min-w-0">
          <PlayerAvatar
            src={avatar}
            name={name}
            pieceLogo={!isUser ? opponent.pieceLogo : undefined}
            sizeClass="w-10 h-10"
            roundedClass="rounded"
            showOnline
          />
          <div className="flex flex-col min-w-0">
            <div className="flex items-center gap-gutter-xs">
              <span
                className={`${
                  !isUser && isAll3gnaBot(opponent.id)
                    ? 'font-all3gna text-title-md text-light-primary dark:text-dark-primary'
                    : 'font-headline text-title-md text-light-on-surface dark:text-dark-on-surface'
                } truncate`}
              >
                {titlePrefix}
                {name}
              </span>
              <span className="font-mono text-label-md text-light-on-surface-variant dark:text-dark-on-surface-variant tabular-nums">
                ({ratingDisplay})
              </span>
              <span className="px-1.5 py-0.5 rounded-sm bg-light-surface-container dark:bg-dark-surface-container text-light-on-surface-variant dark:text-dark-on-surface-variant font-mono text-label-sm">
                {country}
              </span>
            </div>
            <div className="flex items-center gap-gutter-xs text-light-on-surface-variant dark:text-dark-on-surface-variant min-h-[16px]">
              <span className="font-body text-label-sm truncate">
                {capturedList.length > 0 ? `Captured: ${capturedList.join(' ')}` : 'Captured: —'}
              </span>
              {adv > 0 && (
                <span className="font-mono text-label-sm text-light-on-surface dark:text-dark-on-surface tabular-nums font-semibold">
                  +{adv}
                </span>
              )}
            </div>
          </div>
        </div>

        <div className="flex items-center gap-gutter-sm shrink-0">
          {isTurn && (
            <span className="hidden sm:inline font-body text-label-sm text-light-primary dark:text-dark-primary whitespace-nowrap">
              {isUser ? 'Your turn' : 'Calculating...'}
            </span>
          )}
          <div
            className={`px-gutter-md py-gutter-xs rounded font-mono text-mono-lg tabular-nums ${
              isUrgentClock(clockMs)
                ? 'bg-light-error text-light-on-error font-bold'
                : isTurn
                ? 'bg-light-primary dark:bg-dark-primary text-light-on-primary dark:text-dark-on-primary'
                : 'bg-light-surface-container dark:bg-dark-surface-container text-light-on-surface-variant dark:text-dark-on-surface-variant border border-light-outline-variant dark:border-dark-outline-variant'
            }`}
          >
            {formatMatchClock(clockMs)}
          </div>
        </div>
      </div>
    );
  };

  const topSide: 'w' | 'b' = flipped ? 'w' : 'b';
  const bottomSide: 'w' | 'b' = flipped ? 'b' : 'w';

  return (
    <div className="w-full max-w-[1000px] flex flex-col gap-gutter-md">
      {/* Mode Switcher: Bot Arena vs Live Real-User WebSocket Multiplayer */}
      <div className="flex flex-wrap items-center justify-between gap-gutter-sm rounded-md bg-light-surface-container-lowest dark:bg-dark-surface-container-low border border-light-outline-variant dark:border-dark-outline-variant px-gutter-md py-gutter-sm">
        <div
          role="tablist"
          aria-label="Play arena mode"
          className="flex items-center gap-1 p-1 rounded bg-light-surface-container dark:bg-dark-surface-container border border-light-outline-variant dark:border-dark-outline-variant"
        >
          <button
            type="button"
            role="tab"
            aria-selected={arenaMode === 'bots'}
            onClick={() => setArenaMode('bots')}
            className={`px-3 py-1.5 rounded-sm font-headline text-label-md transition-colors whitespace-nowrap ${
              arenaMode === 'bots'
                ? 'bg-light-surface-container-lowest dark:bg-dark-surface-container-high text-light-on-surface dark:text-dark-on-surface shadow-sm'
                : 'text-light-on-surface-variant dark:text-dark-on-surface-variant hover:text-light-on-surface'
            }`}
          >
            Play vs Bots &amp; Engines
          </button>
          <button
            type="button"
            role="tab"
            aria-selected={arenaMode === 'live_pvp'}
            onClick={() => setArenaMode('live_pvp')}
            className={`inline-flex items-center gap-1.5 px-3 py-1.5 rounded-sm font-headline text-label-md transition-colors whitespace-nowrap ${
              arenaMode === 'live_pvp'
                ? 'bg-light-primary text-light-on-primary shadow-sm'
                : 'text-light-on-surface-variant dark:text-dark-on-surface-variant hover:text-light-on-surface'
            }`}
          >
            <span className="inline-block w-2 h-2 rounded-full bg-success" aria-hidden="true" />
            <span>Play Live User (Online)</span>
          </button>
        </div>

        <span className="font-body text-label-sm text-light-on-surface-variant dark:text-dark-on-surface-variant">
          {arenaMode === 'live_pvp'
            ? 'Real-time WebSocket multiplayer · Direct challenges & instant pairing'
            : 'Real-time synced clocks · Minutes above 1m, tenths below 60s'}
        </span>
      </div>

      {arenaMode === 'live_pvp' ? (
        <LivePvpArena
          settings={settings}
          userRating={userRating}
          onUpdateRating={onUpdateRating}
          onRecordMatch={onRecordMatch}
          initialJoinCode={initialJoinCode}
          onConsumeJoinCode={onConsumeJoinCode}
        />
      ) : (
        <div className="w-full grid grid-cols-1 lg:grid-cols-[minmax(0,1fr)_360px] gap-gutter-lg items-start">
          {/* Left Column: Opponent Bar + 8x8 Board + Player Bar */}
          <section aria-label="Chessboard arena" className="flex flex-col gap-gutter-sm w-full max-w-[580px] mx-auto">
            {renderPlayerBar(topSide)}

        <Chessboard
          fen={displayedFen}
          flipped={flipped}
          interactive={!gameResult && isViewingLive && liveTurn === userColor}
          allowedColor={userColor}
          lastMove={displayedLastMove}
          showCoordinates={settings.showCoordinates}
          showLegalMoves={settings.showLegalMoves}
          autoQueen={settings.autoQueen}
          onMove={handlePlayerMove}
        />

        {renderPlayerBar(bottomSide)}
      </section>

      {/* Right Column: Match Inspector & Controls */}
      <aside aria-label="Match inspector" className="w-full">
        <article className="w-full rounded-md bg-light-surface-container-lowest dark:bg-dark-surface-container-low border border-light-outline-variant dark:border-dark-outline-variant flex flex-col overflow-hidden">
          {/* Match Header */}
          <header className="px-gutter-lg py-gutter-md border-b border-light-outline-variant dark:border-dark-outline-variant flex items-center justify-between gap-gutter-sm">
            <div className="flex flex-col gap-gutter-xs min-w-0">
              <div className="flex items-center gap-gutter-sm">
                <span
                  role="status"
                  className="inline-flex items-center gap-gutter-xs px-gutter-sm py-0.5 rounded-full bg-light-surface-container dark:bg-dark-surface-container text-light-on-surface-variant dark:text-dark-on-surface-variant border border-light-outline-variant dark:border-dark-outline-variant font-body text-label-sm whitespace-nowrap"
                >
                  {timeControl.label}
                </span>
                <span className="font-body text-label-sm text-light-secondary dark:text-dark-secondary">
                  {isRated ? 'Rated' : 'Unrated'}
                </span>
              </div>
              <h1 className="font-headline text-title-md text-light-on-surface dark:text-dark-on-surface truncate">
                {openingTitle}
              </h1>
            </div>

            <div className="flex items-center gap-gutter-xs shrink-0">
              <button
                type="button"
                aria-label="Flip board"
                title="Flip board"
                onClick={() => setFlipped((f) => !f)}
                className="inline-flex items-center justify-center w-9 h-9 rounded bg-light-surface-container-lowest dark:bg-dark-surface-container text-light-on-surface-variant dark:text-dark-on-surface-variant border border-light-outline-variant dark:border-dark-outline-variant transition-colors duration-100 hover:bg-light-surface-container-low dark:hover:bg-dark-surface-container-high hover:text-light-on-surface dark:hover:text-dark-on-surface focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-light-primary"
              >
                <span className="material-symbols-outlined text-[20px]" aria-hidden="true">
                  swap_vert
                </span>
              </button>
              <button
                type="button"
                aria-label={settings.soundEnabled ? 'Mute sound' : 'Enable sound'}
                title={settings.soundEnabled ? 'Mute sound' : 'Enable sound'}
                onClick={onToggleSound}
                className="inline-flex items-center justify-center w-9 h-9 rounded bg-light-surface-container-lowest dark:bg-dark-surface-container text-light-on-surface-variant dark:text-dark-on-surface-variant border border-light-outline-variant dark:border-dark-outline-variant transition-colors duration-100 hover:bg-light-surface-container-low dark:hover:bg-dark-surface-container-high hover:text-light-on-surface dark:hover:text-dark-on-surface focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-light-primary"
              >
                <span className="material-symbols-outlined text-[20px]" aria-hidden="true">
                  {settings.soundEnabled ? 'volume_up' : 'volume_off'}
                </span>
              </button>
            </div>
          </header>

          {/* Real-Time Engine Analysis Dropdown */}
          <EngineAnalysisDropdown fen={displayedFen} />

          {/* Inspector Tabs */}
          <div className="px-gutter-lg pt-gutter-md">
            <div className="w-full">
              <div
                role="tablist"
                aria-label="Match inspector sections"
                className="grid grid-cols-3 gap-gutter-xs p-gutter-xs rounded bg-light-surface-container dark:bg-dark-surface-container border border-light-outline-variant dark:border-dark-outline-variant"
              >
                {(['moves', 'chat', 'info'] as const).map((tabId) => {
                  const isActive = activeTab === tabId;
                  const label = tabId.charAt(0).toUpperCase() + tabId.slice(1);
                  return (
                    <button
                      key={tabId}
                      role="tab"
                      type="button"
                      aria-selected={isActive}
                      onClick={() => setActiveTab(tabId)}
                      className={`px-gutter-sm py-gutter-xs rounded-sm font-body text-label-lg transition-colors duration-100 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-light-primary ${
                        isActive
                          ? 'bg-light-surface-container-lowest dark:bg-dark-surface-container-high text-light-on-surface dark:text-dark-on-surface'
                          : 'text-light-on-surface-variant dark:text-dark-on-surface-variant hover:text-light-on-surface dark:hover:text-dark-on-surface'
                      }`}
                    >
                      {label}
                    </button>
                  );
                })}
              </div>

              {/* Moves Panel */}
              {activeTab === 'moves' && (
                <div role="tabpanel" className="py-gutter-md">
                  <div
                    ref={moveTableContainerRef}
                    className="h-[260px] overflow-y-auto rounded border border-light-outline-variant dark:border-dark-outline-variant"
                  >
                    <table className="w-full text-left border-collapse font-mono text-mono-md tabular-nums">
                      <thead className="sticky top-0 bg-light-surface-container dark:bg-dark-surface-container text-light-on-surface-variant dark:text-dark-on-surface-variant text-label-sm font-body border-b border-light-outline-variant dark:border-dark-outline-variant">
                        <tr>
                          <th className="py-gutter-xs px-gutter-sm w-10">#</th>
                          <th className="py-gutter-xs px-gutter-sm">White</th>
                          <th className="py-gutter-xs px-gutter-sm">Black</th>
                        </tr>
                      </thead>
                      <tbody>
                        {moveRows.length === 0 ? (
                          <tr>
                            <td
                              colSpan={3}
                              className="py-gutter-lg px-gutter-md text-center font-body text-body-md text-light-on-surface-variant dark:text-dark-on-surface-variant"
                            >
                              {userColor === 'w'
                                ? 'Make the opening move to begin.'
                                : `${opponent.name} is playing White's opening move...`}
                            </td>
                          </tr>
                        ) : (
                          moveRows.map((row, rIdx) => (
                            <tr
                              key={row.moveNumber}
                              className={
                                rIdx % 2 === 0
                                  ? 'bg-light-surface-container-lowest dark:bg-dark-surface-container-lowest'
                                  : 'bg-light-surface-container-low dark:bg-dark-surface-container-low'
                              }
                            >
                              <td className="py-1.5 px-gutter-sm text-light-on-surface-variant dark:text-dark-on-surface-variant">
                                {row.moveNumber}.
                              </td>
                              <td className="p-0">
                                {row.white && (
                                  <button
                                    type="button"
                                    onClick={() => setViewIndex(row.white!.index)}
                                    className={`w-full text-left py-1.5 px-gutter-sm transition-colors ${
                                      viewIndex === row.white.index
                                        ? 'bg-board-highlight/60 font-bold text-light-on-surface'
                                        : 'text-light-on-surface dark:text-dark-on-surface hover:bg-light-surface-container dark:hover:bg-dark-surface-container'
                                    }`}
                                  >
                                    {row.white.san}
                                  </button>
                                )}
                              </td>
                              <td className="p-0">
                                {row.black && (
                                  <button
                                    type="button"
                                    onClick={() => setViewIndex(row.black!.index)}
                                    className={`w-full text-left py-1.5 px-gutter-sm transition-colors ${
                                      viewIndex === row.black.index
                                        ? 'bg-board-highlight/60 font-bold text-light-on-surface'
                                        : 'text-light-on-surface dark:text-dark-on-surface hover:bg-light-surface-container dark:hover:bg-dark-surface-container'
                                    }`}
                                  >
                                    {row.black.san}
                                  </button>
                                )}
                              </td>
                            </tr>
                          ))
                        )}
                      </tbody>
                    </table>
                  </div>

                  {/* Move Navigation Controls */}
                  <div className="grid grid-cols-4 gap-gutter-xs mt-gutter-sm">
                    <button
                      type="button"
                      aria-label="First move"
                      disabled={snapshots.length === 0 || viewIndex <= -1}
                      onClick={() => setViewIndex(-1)}
                      className="flex items-center justify-center py-gutter-xs rounded bg-light-surface-container-low dark:bg-dark-surface-container border border-light-outline-variant dark:border-dark-outline-variant text-light-on-surface-variant dark:text-dark-on-surface-variant hover:bg-light-surface-container dark:hover:bg-dark-surface-container-high hover:text-light-on-surface disabled:opacity-40 transition-colors duration-100"
                    >
                      <span className="material-symbols-outlined text-[18px]" aria-hidden="true">
                        first_page
                      </span>
                    </button>
                    <button
                      type="button"
                      aria-label="Previous move"
                      disabled={snapshots.length === 0 || viewIndex < 0}
                      onClick={() => setViewIndex((i) => Math.max(-1, i - 1))}
                      className="flex items-center justify-center py-gutter-xs rounded bg-light-surface-container-low dark:bg-dark-surface-container border border-light-outline-variant dark:border-dark-outline-variant text-light-on-surface-variant dark:text-dark-on-surface-variant hover:bg-light-surface-container dark:hover:bg-dark-surface-container-high hover:text-light-on-surface disabled:opacity-40 transition-colors duration-100"
                    >
                      <span className="material-symbols-outlined text-[18px]" aria-hidden="true">
                        chevron_left
                      </span>
                    </button>
                    <button
                      type="button"
                      aria-label="Next move"
                      disabled={viewIndex >= snapshots.length - 1}
                      onClick={() => setViewIndex((i) => Math.min(snapshots.length - 1, i + 1))}
                      className="flex items-center justify-center py-gutter-xs rounded bg-light-surface-container-low dark:bg-dark-surface-container border border-light-outline-variant dark:border-dark-outline-variant text-light-on-surface-variant dark:text-dark-on-surface-variant hover:bg-light-surface-container dark:hover:bg-dark-surface-container-high hover:text-light-on-surface disabled:opacity-40 transition-colors duration-100"
                    >
                      <span className="material-symbols-outlined text-[18px]" aria-hidden="true">
                        chevron_right
                      </span>
                    </button>
                    <button
                      type="button"
                      aria-label="Latest move"
                      disabled={viewIndex >= snapshots.length - 1}
                      onClick={() => setViewIndex(snapshots.length - 1)}
                      className="flex items-center justify-center py-gutter-xs rounded bg-light-surface-container-low dark:bg-dark-surface-container border border-light-outline-variant dark:border-dark-outline-variant text-light-on-surface-variant dark:text-dark-on-surface-variant hover:bg-light-surface-container dark:hover:bg-dark-surface-container-high hover:text-light-on-surface disabled:opacity-40 transition-colors duration-100"
                    >
                      <span className="material-symbols-outlined text-[18px]" aria-hidden="true">
                        last_page
                      </span>
                    </button>
                  </div>

                  {!isViewingLive && snapshots.length > 0 && (
                    <button
                      type="button"
                      onClick={() => setViewIndex(snapshots.length - 1)}
                      className="mt-gutter-xs w-full py-1.5 rounded bg-light-surface-variant dark:bg-dark-surface-variant text-light-primary dark:text-dark-primary font-body text-label-md hover:opacity-90 transition-opacity"
                    >
                      Return to live position
                    </button>
                  )}
                </div>
              )}

              {/* Chat Panel */}
              {activeTab === 'chat' && (
                <div role="tabpanel" className="py-gutter-md flex flex-col gap-gutter-sm">
                  <div className="h-[240px] overflow-y-auto rounded border border-light-outline-variant dark:border-dark-outline-variant bg-light-surface-container-low dark:bg-dark-surface-container p-gutter-sm flex flex-col gap-gutter-xs">
                    {chatMessages.map((msg) => (
                      <p
                        key={msg.id}
                        className="font-body text-body-md text-light-on-surface-variant dark:text-dark-on-surface-variant"
                      >
                        <strong
                          className={
                            msg.isUser
                              ? 'text-light-primary dark:text-dark-primary'
                              : 'text-light-on-surface dark:text-dark-on-surface'
                          }
                        >
                          {msg.sender}:
                        </strong>{' '}
                        {msg.text}
                      </p>
                    ))}
                  </div>
                  <form onSubmit={handleSendChat} className="flex items-center gap-gutter-xs">
                    <input
                      type="text"
                      value={chatInput}
                      onChange={(e) => setChatInput(e.target.value)}
                      placeholder="Send a message..."
                      aria-label="Match chat message"
                      className="flex-1 min-w-0 rounded border border-light-outline-variant dark:border-dark-outline-variant bg-light-surface-container-lowest dark:bg-dark-surface-container px-gutter-sm py-gutter-xs font-body text-body-md text-light-on-surface dark:text-dark-on-surface focus:border-light-primary focus:outline-none focus:ring-1 focus:ring-light-primary"
                    />
                    <button
                      type="submit"
                      className="px-gutter-md py-gutter-xs rounded bg-light-primary text-light-on-primary font-body text-label-lg hover:bg-light-primary-container transition-colors duration-100 whitespace-nowrap"
                    >
                      Send
                    </button>
                  </form>
                </div>
              )}

              {/* Info Panel */}
              {activeTab === 'info' && (
                <div role="tabpanel" className="py-gutter-md flex flex-col gap-gutter-sm">
                  <div className="rounded border border-light-outline-variant dark:border-dark-outline-variant bg-light-surface-container-low dark:bg-dark-surface-container p-gutter-md flex flex-col gap-gutter-sm">
                    <div className="flex items-center justify-between gap-2">
                      <span className="font-body text-label-md text-light-on-surface-variant dark:text-dark-on-surface-variant">
                        Opening
                      </span>
                      <span className="font-body text-label-md text-light-on-surface dark:text-dark-on-surface text-right">
                        {openingEco}
                      </span>
                    </div>
                    <div className="flex items-center justify-between gap-2">
                      <span className="font-body text-label-md text-light-on-surface-variant dark:text-dark-on-surface-variant">
                        Time control
                      </span>
                      <span className="font-mono text-label-md text-light-on-surface dark:text-dark-on-surface tabular-nums">
                        {timeControl.description}
                      </span>
                    </div>
                    <div className="flex items-center justify-between gap-2">
                      <span className="font-body text-label-md text-light-on-surface-variant dark:text-dark-on-surface-variant">
                        Rating stakes
                      </span>
                      <span className="font-mono text-label-md text-success tabular-nums">
                        {isRated
                          ? `+${stakes.win} / ${stakes.draw >= 0 ? `+${stakes.draw}` : stakes.draw} / ${stakes.loss}`
                          : 'Unrated (±0)'}
                      </span>
                    </div>
                    <div className="flex items-center justify-between gap-2">
                      <span className="font-body text-label-md text-light-on-surface-variant dark:text-dark-on-surface-variant">
                        Opponent
                      </span>
                      <span className="font-body text-label-md text-light-on-surface dark:text-dark-on-surface">
                        {opponent.title ? `${opponent.title} ` : ''}
                        {opponent.name} ({opponent.rating})
                      </span>
                    </div>
                  </div>
                  <button
                    type="button"
                    onClick={handleCopyPgn}
                    className="w-full py-gutter-xs px-gutter-md rounded border border-light-outline-variant dark:border-dark-outline-variant bg-light-surface-container-lowest dark:bg-dark-surface-container text-light-on-surface dark:text-dark-on-surface font-body text-label-md hover:bg-light-surface-container dark:hover:bg-dark-surface-container-high transition-colors"
                  >
                    {pgnCopied ? 'Copied move list to clipboard' : 'Copy move list (PGN)'}
                  </button>
                </div>
              )}
            </div>
          </div>

          {/* Game Result Banner */}
          {gameResult && (
            <div className="mx-gutter-lg mb-gutter-md p-gutter-md rounded bg-light-surface-container dark:bg-dark-surface-container border border-light-outline-variant dark:border-dark-outline-variant flex items-center justify-between gap-gutter-sm">
              <div className="min-w-0">
                <p className="font-headline text-label-lg text-light-on-surface dark:text-dark-on-surface">
                  {gameResult.headline}
                </p>
                <p className="font-body text-label-sm text-light-on-surface-variant dark:text-dark-on-surface-variant">
                  {gameResult.reason} · {gameResult.score}
                </p>
              </div>
              <span
                className={`font-mono text-label-lg tabular-nums font-bold shrink-0 ${
                  gameResult.ratingDelta > 0
                    ? 'text-success'
                    : gameResult.ratingDelta < 0
                    ? 'text-light-error dark:text-dark-error'
                    : 'text-light-on-surface-variant dark:text-dark-on-surface-variant'
                }`}
              >
                {gameResult.ratingDelta > 0
                  ? `+${gameResult.ratingDelta}`
                  : gameResult.ratingDelta === 0
                  ? '±0'
                  : gameResult.ratingDelta}
              </span>
            </div>
          )}

          {/* Match Actions Footer */}
          <footer className="px-gutter-lg pb-gutter-lg pt-gutter-sm flex flex-col gap-gutter-sm border-t border-light-outline-variant dark:border-dark-outline-variant bg-light-surface-container-low dark:bg-dark-surface-container">
            {!gameResult && !confirmResign && (
              <div className="grid grid-cols-2 gap-gutter-sm">
                <button
                  type="button"
                  onClick={handleOfferDraw}
                  className="inline-flex items-center justify-center gap-gutter-sm px-gutter-md py-gutter-sm min-h-[40px] rounded bg-light-surface-container-lowest dark:bg-dark-surface-container-low text-light-on-surface dark:text-dark-on-surface border border-light-outline-variant dark:border-dark-outline-variant font-body text-label-lg transition-colors duration-100 hover:bg-light-surface-container dark:hover:bg-dark-surface-container-high focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-light-primary active:scale-[0.98]"
                >
                  Offer draw
                </button>

                <button
                  type="button"
                  onClick={() => setConfirmResign(true)}
                  className="inline-flex items-center justify-center gap-gutter-sm px-gutter-md py-gutter-sm min-h-[40px] rounded bg-light-error-container text-light-on-error-container font-body text-label-lg transition-colors duration-100 hover:bg-light-error hover:text-light-on-error focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-light-error active:scale-[0.98]"
                >
                  Resign
                </button>
              </div>
            )}

            {!gameResult && confirmResign && (
              <div className="grid grid-cols-2 gap-gutter-sm">
                <button
                  type="button"
                  onClick={handleConfirmResign}
                  className="inline-flex items-center justify-center px-gutter-md py-gutter-sm min-h-[40px] rounded bg-light-error text-light-on-error font-body text-label-lg transition-colors"
                >
                  Confirm resign
                </button>
                <button
                  type="button"
                  onClick={() => setConfirmResign(false)}
                  className="inline-flex items-center justify-center px-gutter-md py-gutter-sm min-h-[40px] rounded bg-light-surface-container-lowest dark:bg-dark-surface-container-low text-light-on-surface dark:text-dark-on-surface border border-light-outline-variant dark:border-dark-outline-variant font-body text-label-lg transition-colors"
                >
                  Cancel
                </button>
              </div>
            )}

            <button
              type="button"
              onClick={() => {
                setPendingNewTc(timeControl);
                setPendingNewOpp(opponent);
                setPendingRated(isRated);
                setPendingUserColor(userColor);
                setShowNewMatchModal(true);
              }}
              className="w-full inline-flex items-center justify-center gap-gutter-sm px-gutter-md py-gutter-sm min-h-[40px] rounded bg-light-primary text-light-on-primary font-body text-label-lg transition-colors duration-100 hover:bg-light-primary-container focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-light-primary focus-visible:ring-offset-2 active:scale-[0.98]"
            >
              <span className="material-symbols-outlined text-[18px]" aria-hidden="true">
                bolt
              </span>
              <span>New {timeControl.id} match</span>
            </button>
          </footer>
        </article>
      </aside>

      {/* New Match Configuration Modal (Engines, Rating Ranges, Rated/Unrated, Side) */}
      {showNewMatchModal && (
        <div
          role="dialog"
          aria-modal="true"
          aria-labelledby="new-match-heading"
          className="fixed inset-0 z-50 flex items-center justify-center bg-light-on-surface/40 backdrop-blur-[2px] p-gutter-md"
          onClick={() => setShowNewMatchModal(false)}
        >
          <div
            className="w-full max-w-xl rounded-md bg-light-surface-container-lowest dark:bg-dark-surface-container-low border border-light-outline-variant dark:border-dark-outline-variant shadow-xl overflow-hidden flex flex-col max-h-[90vh]"
            onClick={(e) => e.stopPropagation()}
          >
            <header className="px-gutter-lg py-gutter-md border-b border-light-outline-variant dark:border-dark-outline-variant flex items-center justify-between shrink-0">
              <div>
                <h2
                  id="new-match-heading"
                  className="font-headline text-title-lg text-light-on-surface dark:text-dark-on-surface"
                >
                  New Match Setup
                </h2>
                <p className="font-body text-label-sm text-light-on-surface-variant dark:text-dark-on-surface-variant">
                  Choose a time control, rated or unrated mode, and any player or top chess engine
                </p>
              </div>
              <button
                type="button"
                aria-label="Close new match modal"
                onClick={() => setShowNewMatchModal(false)}
                className="inline-flex items-center justify-center w-9 h-9 rounded text-light-on-surface-variant hover:bg-light-surface-container dark:hover:bg-dark-surface-container"
              >
                <span className="material-symbols-outlined text-[20px]" aria-hidden="true">
                  close
                </span>
              </button>
            </header>

            <div className="p-gutter-lg flex flex-col gap-gutter-md overflow-y-auto">
              {/* Time Control */}
              <div>
                <p className="font-body text-label-md text-light-on-surface-variant dark:text-dark-on-surface-variant mb-gutter-xs">
                  Time Control
                </p>
                <div className="grid grid-cols-2 sm:grid-cols-4 gap-gutter-xs">
                  {TIME_CONTROLS.map((tc) => (
                    <button
                      key={tc.id}
                      type="button"
                      onClick={() => setPendingNewTc(tc)}
                      className={`px-gutter-sm py-gutter-xs rounded border text-left transition-colors ${
                        pendingNewTc.id === tc.id
                          ? 'bg-light-surface-variant dark:bg-dark-surface-variant border-light-primary dark:border-dark-primary text-light-primary dark:text-dark-primary'
                          : 'bg-light-surface-container-low dark:bg-dark-surface-container border-light-outline-variant dark:border-dark-outline-variant text-light-on-surface dark:text-dark-on-surface'
                      }`}
                    >
                      <p className="font-headline text-label-md whitespace-nowrap">{tc.label}</p>
                      <p className="font-mono text-label-sm opacity-80 whitespace-nowrap">
                        {tc.description}
                      </p>
                    </button>
                  ))}
                </div>
              </div>

              {/* Rated/Unrated & Side */}
              <div className="grid grid-cols-1 sm:grid-cols-2 gap-gutter-sm">
                <div>
                  <p className="font-body text-label-md text-light-on-surface-variant dark:text-dark-on-surface-variant mb-gutter-xs">
                    Match Mode
                  </p>
                  <div className="grid grid-cols-2 gap-1 p-1 rounded bg-light-surface-container dark:bg-dark-surface-container border border-light-outline-variant dark:border-dark-outline-variant">
                    <button
                      type="button"
                      onClick={() => setPendingRated(true)}
                      className={`py-1.5 rounded-sm font-body text-label-md transition-colors ${
                        pendingRated
                          ? 'bg-light-surface-container-lowest dark:bg-dark-surface-container-high text-light-on-surface dark:text-dark-on-surface shadow-sm'
                          : 'text-light-on-surface-variant dark:text-dark-on-surface-variant'
                      }`}
                    >
                      Rated
                    </button>
                    <button
                      type="button"
                      onClick={() => setPendingRated(false)}
                      className={`py-1.5 rounded-sm font-body text-label-md transition-colors ${
                        !pendingRated
                          ? 'bg-light-surface-container-lowest dark:bg-dark-surface-container-high text-light-on-surface dark:text-dark-on-surface shadow-sm'
                          : 'text-light-on-surface-variant dark:text-dark-on-surface-variant'
                      }`}
                    >
                      Unrated
                    </button>
                  </div>
                </div>

                <div>
                  <p className="font-body text-label-md text-light-on-surface-variant dark:text-dark-on-surface-variant mb-gutter-xs">
                    Play As
                  </p>
                  <div className="grid grid-cols-3 gap-1 p-1 rounded bg-light-surface-container dark:bg-dark-surface-container border border-light-outline-variant dark:border-dark-outline-variant">
                    {(
                      [
                        { id: 'w', label: 'White' },
                        { id: 'random', label: 'Random' },
                        { id: 'b', label: 'Black' },
                      ] as const
                    ).map((sideOpt) => (
                      <button
                        key={sideOpt.id}
                        type="button"
                        onClick={() => setPendingUserColor(sideOpt.id)}
                        className={`py-1.5 rounded-sm font-body text-label-md transition-colors ${
                          pendingUserColor === sideOpt.id
                            ? 'bg-light-surface-container-lowest dark:bg-dark-surface-container-high text-light-on-surface dark:text-dark-on-surface shadow-sm'
                            : 'text-light-on-surface-variant dark:text-dark-on-surface-variant'
                        }`}
                      >
                        {sideOpt.label}
                      </button>
                    ))}
                  </div>
                </div>
              </div>

              {/* Opponent & Engine Roster Filter */}
              <div>
                <p className="font-body text-label-md text-light-on-surface-variant dark:text-dark-on-surface-variant mb-gutter-xs">
                  Opponent or Chess Engine ({filteredOpponents.length})
                </p>

                <div className="flex flex-wrap gap-1 mb-gutter-sm">
                  {OPPONENT_FILTER_TABS.map((tab) => (
                    <button
                      key={tab.id}
                      type="button"
                      onClick={() => setOppCategoryFilter(tab.id)}
                      className={`px-2.5 py-1 rounded text-label-sm font-body transition-colors whitespace-nowrap ${
                        oppCategoryFilter === tab.id
                          ? 'bg-light-primary text-light-on-primary'
                          : 'bg-light-surface-container dark:bg-dark-surface-container text-light-on-surface-variant dark:text-dark-on-surface-variant hover:text-light-on-surface'
                      }`}
                    >
                      {tab.label}
                    </button>
                  ))}
                </div>

                <div className="max-h-[240px] overflow-y-auto flex flex-col gap-gutter-xs pr-1">
                  {filteredOpponents.map((opp) => (
                    <button
                      key={opp.id}
                      type="button"
                      onClick={() => {
                        setPendingNewOpp(opp);
                        if (opp.isUnratedDefault) setPendingRated(false);
                      }}
                      className={`flex items-center justify-between px-gutter-sm py-gutter-xs rounded border text-left transition-colors ${
                        pendingNewOpp.id === opp.id
                          ? 'bg-light-surface-variant dark:bg-dark-surface-variant border-light-primary dark:border-dark-primary'
                          : 'bg-light-surface-container-low dark:bg-dark-surface-container border-light-outline-variant dark:border-dark-outline-variant hover:bg-light-surface-container dark:hover:bg-dark-surface-container-high'
                      }`}
                    >
                      <div className="flex items-center gap-gutter-sm min-w-0">
                        <PlayerAvatar
                          src={opp.avatar}
                          name={opp.name}
                          pieceLogo={opp.pieceLogo}
                          sizeClass="w-8 h-8"
                          roundedClass="rounded"
                          showOnline={false}
                        />
                        <div className="min-w-0">
                          <div className="flex items-center gap-1.5">
                            {opp.title && (
                              <span className="font-mono text-label-sm font-bold text-light-secondary dark:text-dark-secondary">
                                {opp.title}
                              </span>
                            )}
                            <span
                              className={`${
                                isAll3gnaBot(opp.id)
                                  ? 'font-all3gna text-label-lg text-light-primary dark:text-dark-primary'
                                  : 'font-headline text-label-lg text-light-on-surface dark:text-dark-on-surface'
                              } truncate`}
                            >
                              {opp.name}
                            </span>
                            <span className="font-body text-label-sm text-light-on-surface-variant dark:text-dark-on-surface-variant">
                              · {opp.badgeLabel}
                            </span>
                          </div>
                          <p className="font-body text-label-sm text-light-on-surface-variant dark:text-dark-on-surface-variant truncate">
                            {opp.style}
                          </p>
                        </div>
                      </div>
                      <span className="font-mono text-label-md text-light-on-surface dark:text-dark-on-surface tabular-nums ml-2 shrink-0">
                        {opp.isUnratedDefault ? 'Unrated' : opp.rating}
                      </span>
                    </button>
                  ))}
                </div>
              </div>
            </div>

            <footer className="px-gutter-lg py-gutter-md border-t border-light-outline-variant dark:border-dark-outline-variant bg-light-surface-container-low dark:bg-dark-surface-container flex items-center justify-between gap-gutter-sm shrink-0">
              <span className="font-body text-label-sm text-light-on-surface-variant dark:text-dark-on-surface-variant">
                {pendingRated ? 'Rated match · Elo updated' : 'Unrated match · Practice'}
              </span>
              <div className="flex items-center gap-gutter-sm">
                <button
                  type="button"
                  onClick={() => setShowNewMatchModal(false)}
                  className="px-gutter-md py-gutter-xs min-h-[40px] rounded border border-light-outline-variant dark:border-dark-outline-variant text-light-on-surface dark:text-dark-on-surface font-body text-label-lg"
                >
                  Cancel
                </button>
                <button
                  type="button"
                  onClick={() => {
                    const resolvedColor: Color =
                      pendingUserColor === 'random'
                        ? Math.random() < 0.5
                          ? 'w'
                          : 'b'
                        : pendingUserColor;
                    startFreshMatch(pendingNewOpp, pendingNewTc, {
                      rated: pendingRated,
                      color: resolvedColor,
                    });
                  }}
                  className="px-gutter-md py-gutter-xs min-h-[40px] rounded bg-light-primary text-light-on-primary font-body text-label-lg hover:bg-light-primary-container transition-colors whitespace-nowrap"
                >
                  Start {pendingRated ? 'Rated' : 'Unrated'} Match
                </button>
              </div>
            </footer>
          </div>
        </div>
      )}
        </div>
      )}
    </div>
  );
};
