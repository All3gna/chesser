import React, { useEffect, useMemo, useRef, useState } from 'react';
import { Color, PieceSymbol, Square } from 'chess.js';
import type { LobbySnapshot, RoomPublicState, SeekOffer } from '../../server/liveChessHub';
import { TIME_CONTROLS, TimeControl } from '../data/matchData';
import { PastMatchRecord } from '../data/matchHistoryData';
import { computeCapturedMaterial } from '../engine/chessBot';
import { formatMatchClock, isUrgentClock } from '../utils/clock';
import { playChessSound } from '../utils/sound';
import { Chessboard } from './Chessboard';
import { PlayerAvatar } from './PlayerAvatar';
import { AppSettings } from './SettingsModal';

interface LivePvpArenaProps {
  settings: AppSettings;
  userRating: number;
  onUpdateRating: (
    delta: number,
    meta?: { opponent: string; result: 'Win' | 'Draw' | 'Loss'; timeControl: string }
  ) => void;
  onRecordMatch?: (record: Omit<PastMatchRecord, 'id' | 'date' | 'ratingAfter'>) => void;
  initialJoinCode?: string | null;
  onConsumeJoinCode?: () => void;
}

export const LivePvpArena: React.FC<LivePvpArenaProps> = ({
  settings,
  userRating,
  onUpdateRating,
  onRecordMatch,
  initialJoinCode,
  onConsumeJoinCode,
}) => {
  const [wsStatus, setWsStatus] = useState<'connecting' | 'connected' | 'disconnected'>('connecting');
  const [clientId, setClientId] = useState<string | null>(null);
  const [displayName, setDisplayName] = useState<string>('Elena Vance');
  const [myPieceLogo, setMyPieceLogo] = useState<PieceSymbol>('n');
  const [lobby, setLobby] = useState<LobbySnapshot>({
    onlineCount: 0,
    players: [],
    seeks: [],
    activeRooms: [],
  });

  const [selectedTc, setSelectedTc] = useState<TimeControl>(TIME_CONTROLS[1]);
  const [rated, setRated] = useState<boolean>(true);
  const [sideChoice, setSideChoice] = useState<'w' | 'b' | 'random'>('random');
  const [activeSeek, setActiveSeek] = useState<SeekOffer | null>(null);
  const [joinCodeInput, setJoinCodeInput] = useState<string>(initialJoinCode ?? '');
  const [copiedInvite, setCopiedInvite] = useState<boolean>(false);
  const [errorBanner, setErrorBanner] = useState<string | null>(null);

  const [room, setRoom] = useState<RoomPublicState | null>(null);
  const [nowMs, setNowMs] = useState<number>(() => Date.now());
  const [serverOffsetMs, setServerOffsetMs] = useState<number>(0);
  const [activeTab, setActiveTab] = useState<'moves' | 'chat'>('moves');
  const [chatInput, setChatInput] = useState<string>('');
  const [confirmResign, setConfirmResign] = useState<boolean>(false);

  const wsRef = useRef<WebSocket | null>(null);
  const recordedRoomIdRef = useRef<string | null>(null);
  const prevMoveCountRef = useRef<number>(0);
  const soundEnabledRef = useRef<boolean>(settings.soundEnabled);
  soundEnabledRef.current = settings.soundEnabled;

  // Connect WebSocket to real server-authoritative LiveChessHub
  useEffect(() => {
    let closed = false;
    let reconnectTimer: number | null = null;

    const connect = () => {
      if (closed) return;
      setWsStatus('connecting');
      const protocol = window.location.protocol === 'https:' ? 'wss:' : 'ws:';
      const wsUrl = `${protocol}//${window.location.host}/ws`;
      const ws = new WebSocket(wsUrl);
      wsRef.current = ws;

      ws.onopen = () => {
        if (closed) return;
        setWsStatus('connected');
        setErrorBanner(null);
        ws.send(
          JSON.stringify({
            type: 'profile:update',
            payload: { name: displayName, rating: userRating },
          })
        );
        if (initialJoinCode) {
          ws.send(
            JSON.stringify({
              type: 'match:join_seek',
              payload: { inviteCode: initialJoinCode },
            })
          );
          onConsumeJoinCode?.();
        }
      };

      ws.onmessage = (event) => {
        try {
          const msg = JSON.parse(event.data) as { type: string; payload: unknown };
          if (msg.type === 'session:welcome') {
            const p = msg.payload as {
              clientId: string;
              player: { pieceLogo: PieceSymbol };
              lobby: LobbySnapshot;
            };
            setClientId(p.clientId);
            setMyPieceLogo(p.player.pieceLogo);
            setLobby(p.lobby);
          } else if (msg.type === 'session:profile') {
            const p = msg.payload as { pieceLogo: PieceSymbol };
            setMyPieceLogo(p.pieceLogo);
          } else if (msg.type === 'lobby:state') {
            setLobby(msg.payload as LobbySnapshot);
          } else if (msg.type === 'seek:created') {
            setActiveSeek(msg.payload as SeekOffer);
            setErrorBanner(null);
          } else if (msg.type === 'seek:cancelled') {
            setActiveSeek(null);
          } else if (msg.type === 'match:started' || msg.type === 'game:state') {
            const nextRoom = msg.payload as RoomPublicState;
            setServerOffsetMs(Date.now() - nextRoom.serverNow);
            setNowMs(Date.now());
            setRoom(nextRoom);
            setActiveSeek(null);
            setErrorBanner(null);

            if (nextRoom.moves.length > prevMoveCountRef.current) {
              const latestSan = nextRoom.moves[nextRoom.moves.length - 1] ?? '';
              if (latestSan.includes('+') || latestSan.includes('#')) {
                playChessSound('check', soundEnabledRef.current);
              } else if (latestSan.includes('x')) {
                playChessSound('capture', soundEnabledRef.current);
              } else if (latestSan.startsWith('O-O')) {
                playChessSound('castle', soundEnabledRef.current);
              } else {
                playChessSound('move', soundEnabledRef.current);
              }
            }
            prevMoveCountRef.current = nextRoom.moves.length;
          } else if (msg.type === 'match:error') {
            const err = msg.payload as { message?: string };
            setErrorBanner(err.message ?? 'Unable to complete action');
          }
        } catch {
          // ignore malformed socket frame
        }
      };

      ws.onclose = () => {
        if (closed) return;
        setWsStatus('disconnected');
        reconnectTimer = window.setTimeout(connect, 1800);
      };
    };

    connect();

    return () => {
      closed = true;
      if (reconnectTimer) window.clearTimeout(reconnectTimer);
      wsRef.current?.close();
    };
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []);

  // Real-time 50ms clock sync loop anchored to server time
  useEffect(() => {
    if (!room || room.status !== 'active' || !room.clockStarted) return;
    const timer = window.setInterval(() => {
      setNowMs(Date.now());
    }, 50);
    return () => window.clearInterval(timer);
  }, [room]);

  // Emit Elo & Match History once when PvP game finishes
  useEffect(() => {
    if (!room || room.status !== 'finished' || !clientId) return;
    if (recordedRoomIdRef.current === room.roomId) return;

    const mySide: Color | null =
      room.white.id === clientId ? 'w' : room.black.id === clientId ? 'b' : null;
    if (!mySide) return;

    recordedRoomIdRef.current = room.roomId;
    playChessSound('gameover', settings.soundEnabled);

    const opp = mySide === 'w' ? room.black : room.white;
    const userResult: 'Win' | 'Draw' | 'Loss' =
      room.winner === 'draw' ? 'Draw' : room.winner === mySide ? 'Win' : 'Loss';
    const expected = 1 / (1 + Math.pow(10, (opp.rating - userRating) / 400));
    const scoreNum = userResult === 'Win' ? 1 : userResult === 'Draw' ? 0.5 : 0;
    const delta = room.rated ? Math.round(16 * (scoreNum - expected)) : 0;

    if (delta !== 0) {
      onUpdateRating(delta, {
        opponent: opp.name,
        result: userResult,
        timeControl: room.timeControlLabel,
      });
    }

    onRecordMatch?.({
      opponent: `${opp.name} (Live User)`,
      opponentRating: opp.rating,
      userColor: mySide,
      result: userResult,
      score: room.score ?? '½–½',
      reason: room.reason ?? 'Live Match',
      timeControl: room.timeControlLabel,
      rated: room.rated,
      ratingDelta: delta,
      opening: 'Live PvP Match',
      moves: room.moves,
    });
  }, [room, clientId, userRating, settings.soundEnabled, onUpdateRating, onRecordMatch]);

  const sendWs = (type: string, payload: Record<string, unknown>) => {
    if (wsRef.current?.readyState === WebSocket.OPEN) {
      wsRef.current.send(JSON.stringify({ type, payload }));
    }
  };

  const handleSaveName = (e: React.FormEvent) => {
    e.preventDefault();
    sendWs('profile:update', { name: displayName, rating: userRating });
  };

  const handleQuickFind = () => {
    setErrorBanner(null);
    sendWs('profile:update', { name: displayName, rating: userRating });
    sendWs('match:quick_find', {
      timeControlId: selectedTc.id,
      rated,
      preferredColor: sideChoice,
    });
  };

  const handleCreateChallenge = (isPrivate: boolean) => {
    setErrorBanner(null);
    sendWs('profile:update', { name: displayName, rating: userRating });
    sendWs('seek:create', {
      timeControlId: selectedTc.id,
      rated,
      preferredColor: sideChoice,
      isPrivate,
    });
  };

  const handleJoinCode = (e: React.FormEvent) => {
    e.preventDefault();
    const cleaned = joinCodeInput.trim();
    if (!cleaned) return;
    sendWs('profile:update', { name: displayName, rating: userRating });
    sendWs('match:join_seek', { inviteCode: cleaned });
  };

  const copyInviteUrl = (code: string) => {
    const url = `${window.location.origin}/?join=${encodeURIComponent(code)}`;
    navigator.clipboard?.writeText(url).catch(() => {});
    setCopiedInvite(true);
    window.setTimeout(() => setCopiedInvite(false), 1800);
  };

  // Compute live clocks synced against server timestamp
  const { liveWhiteMs, liveBlackMs } = useMemo(() => {
    if (!room) return { liveWhiteMs: 0, liveBlackMs: 0 };
    if (room.status !== 'active' || !room.clockStarted) {
      return { liveWhiteMs: room.whiteMs, liveBlackMs: room.blackMs };
    }
    const serverEstimateNow = nowMs - serverOffsetMs;
    const elapsedSinceServerSnapshot = Math.max(0, serverEstimateNow - room.serverNow);
    return {
      liveWhiteMs:
        room.turn === 'w' ? Math.max(0, room.whiteMs - elapsedSinceServerSnapshot) : room.whiteMs,
      liveBlackMs:
        room.turn === 'b' ? Math.max(0, room.blackMs - elapsedSinceServerSnapshot) : room.blackMs,
    };
  }, [room, nowMs, serverOffsetMs]);

  const capturedSummary = useMemo(
    () => (room ? computeCapturedMaterial(room.fen) : null),
    [room]
  );

  // Active Live PvP Game View
  if (room) {
    const mySide: Color | null =
      room.white.id === clientId ? 'w' : room.black.id === clientId ? 'b' : null;
    const isSpectator = mySide === null;
    const flipped = mySide === 'b';
    const topSide: Color = flipped ? 'w' : 'b';
    const bottomSide: Color = flipped ? 'b' : 'w';

    const renderPvpBar = (side: Color) => {
      const player = side === 'w' ? room.white : room.black;
      const clockMs = side === 'w' ? liveWhiteMs : liveBlackMs;
      const isTurn = room.status === 'active' && room.turn === side;
      const isUrgent = isUrgentClock(clockMs);
      const capturedList = capturedSummary
        ? side === 'w'
          ? capturedSummary.whiteCapturedSymbols
          : capturedSummary.blackCapturedSymbols
        : [];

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
              name={player.name}
              pieceLogo={player.pieceLogo}
              pieceColor={side}
              sizeClass="w-10 h-10"
              showOnline
            />
            <div className="min-w-0">
              <div className="flex items-center gap-1.5">
                <span className="font-headline text-title-md text-light-on-surface dark:text-dark-on-surface truncate">
                  {player.name}
                </span>
                <span className="font-mono text-label-md text-light-on-surface-variant dark:text-dark-on-surface-variant tabular-nums">
                  ({player.rating})
                </span>
                {player.id === clientId && (
                  <span className="font-body text-label-sm text-light-primary dark:text-dark-primary font-semibold">
                    You
                  </span>
                )}
              </div>
              <p className="font-body text-label-sm text-light-on-surface-variant dark:text-dark-on-surface-variant truncate">
                {capturedList.length > 0 ? `Captured: ${capturedList.join(' ')}` : 'Live Opponent'}
              </p>
            </div>
          </div>

          <div
            data-testid={`pvp-clock-${side}`}
            className={`px-gutter-md py-gutter-xs rounded font-mono text-mono-lg tabular-nums shrink-0 ${
              isUrgent && isTurn
                ? 'bg-light-error text-light-on-error'
                : isTurn
                ? 'bg-light-primary dark:bg-dark-primary text-light-on-primary dark:text-dark-on-primary'
                : 'bg-light-surface-container dark:bg-dark-surface-container text-light-on-surface-variant dark:text-dark-on-surface-variant border border-light-outline-variant dark:border-dark-outline-variant'
            }`}
          >
            {formatMatchClock(clockMs)}
          </div>
        </div>
      );
    };

    const handlePvpMove = (from: Square, to: Square, promotion?: PieceSymbol): boolean => {
      if (isSpectator || room.status !== 'active' || room.turn !== mySide) return false;
      sendWs('game:move', { roomId: room.roomId, from, to, promotion });
      return true;
    };

    return (
      <div className="w-full max-w-[1000px] grid grid-cols-1 lg:grid-cols-[minmax(0,1fr)_360px] gap-gutter-lg items-start">
        <section aria-label="Live multiplayer chessboard" className="flex flex-col gap-gutter-sm w-full max-w-[580px] mx-auto">
          {renderPvpBar(topSide)}

          <Chessboard
            fen={room.fen}
            flipped={flipped}
            interactive={!isSpectator && room.status === 'active' && room.turn === mySide}
            allowedColor={mySide ?? 'w'}
            lastMove={room.lastMove}
            showCoordinates={settings.showCoordinates}
            showLegalMoves={settings.showLegalMoves}
            autoQueen={settings.autoQueen}
            onMove={handlePvpMove}
          />

          {renderPvpBar(bottomSide)}
        </section>

        <aside className="rounded-md bg-light-surface-container-lowest dark:bg-dark-surface-container-low border border-light-outline-variant dark:border-dark-outline-variant flex flex-col overflow-hidden">
          <header className="px-gutter-lg py-gutter-md border-b border-light-outline-variant dark:border-dark-outline-variant flex items-center justify-between gap-2">
            <div>
              <p className="font-body text-label-sm text-light-secondary dark:text-dark-secondary">
                Live Player Match · {room.timeControlLabel} · {room.rated ? 'Rated' : 'Unrated'}
              </p>
              <h2 className="font-headline text-title-md text-light-on-surface dark:text-dark-on-surface">
                {room.white.name} vs {room.black.name}
              </h2>
            </div>
            <button
              type="button"
              onClick={() => {
                setRoom(null);
                prevMoveCountRef.current = 0;
              }}
              className="px-2.5 py-1 rounded border border-light-outline-variant dark:border-dark-outline-variant font-body text-label-sm hover:bg-light-surface-container"
            >
              Lobby
            </button>
          </header>

          {room.drawOfferFrom && room.drawOfferFrom !== mySide && room.status === 'active' && (
            <div className="mx-gutter-md mt-gutter-md p-gutter-sm rounded bg-light-surface-variant dark:bg-dark-surface-variant border border-light-primary/40 flex items-center justify-between gap-2">
              <span className="font-body text-label-md text-light-on-surface dark:text-dark-on-surface">
                Opponent offers a draw
              </span>
              <div className="flex items-center gap-1">
                <button
                  type="button"
                  onClick={() => sendWs('game:respond_draw', { roomId: room.roomId, accept: true })}
                  className="px-2 py-1 rounded bg-light-primary text-light-on-primary text-label-sm"
                >
                  Accept
                </button>
                <button
                  type="button"
                  onClick={() => sendWs('game:respond_draw', { roomId: room.roomId, accept: false })}
                  className="px-2 py-1 rounded border border-light-outline-variant text-label-sm"
                >
                  Decline
                </button>
              </div>
            </div>
          )}

          <div className="p-gutter-md flex flex-col gap-gutter-sm">
            <div
              role="tablist"
              className="grid grid-cols-2 gap-1 p-1 rounded bg-light-surface-container dark:bg-dark-surface-container border border-light-outline-variant dark:border-dark-outline-variant"
            >
              {(['moves', 'chat'] as const).map((tab) => (
                <button
                  key={tab}
                  type="button"
                  role="tab"
                  aria-selected={activeTab === tab}
                  onClick={() => setActiveTab(tab)}
                  className={`py-1 rounded-sm font-body text-label-md capitalize ${
                    activeTab === tab
                      ? 'bg-light-surface-container-lowest dark:bg-dark-surface-container-high font-semibold shadow-sm'
                      : 'text-light-on-surface-variant dark:text-dark-on-surface-variant'
                  }`}
                >
                  {tab} {tab === 'chat' && room.chat.length > 0 ? `(${room.chat.length})` : ''}
                </button>
              ))}
            </div>

            {activeTab === 'moves' ? (
              <div className="h-[240px] overflow-y-auto rounded border border-light-outline-variant dark:border-dark-outline-variant bg-light-surface-container-low dark:bg-dark-surface-container p-gutter-sm font-mono text-mono-md tabular-nums">
                {room.moves.length === 0 ? (
                  <p className="font-body text-body-md text-light-on-surface-variant dark:text-dark-on-surface-variant">
                    {mySide === 'w'
                      ? 'Make White’s opening move to start the live clocks.'
                      : 'Waiting for White to make the opening move...'}
                  </p>
                ) : (
                  <div className="flex flex-wrap gap-x-2 gap-y-1">
                    {room.moves.map((san, idx) => (
                      <span key={idx}>
                        {idx % 2 === 0 ? `${Math.floor(idx / 2) + 1}. ` : ''}
                        {san}
                      </span>
                    ))}
                  </div>
                )}
              </div>
            ) : (
              <div className="flex flex-col gap-gutter-xs">
                <div className="h-[196px] overflow-y-auto rounded border border-light-outline-variant dark:border-dark-outline-variant bg-light-surface-container-low dark:bg-dark-surface-container p-gutter-sm flex flex-col gap-1.5">
                  {room.chat.length === 0 ? (
                    <p className="font-body text-label-sm text-light-on-surface-variant dark:text-dark-on-surface-variant">
                      Live match chat connected. Say hello!
                    </p>
                  ) : (
                    room.chat.map((m) => (
                      <p key={m.id} className="font-body text-body-md">
                        <strong className="text-light-primary dark:text-dark-primary">
                          {m.senderName}:
                        </strong>{' '}
                        {m.text}
                      </p>
                    ))
                  )}
                </div>
                <form
                  onSubmit={(e) => {
                    e.preventDefault();
                    if (!chatInput.trim()) return;
                    sendWs('game:chat', { roomId: room.roomId, text: chatInput });
                    setChatInput('');
                  }}
                  className="flex items-center gap-1"
                >
                  <input
                    type="text"
                    value={chatInput}
                    onChange={(e) => setChatInput(e.target.value)}
                    placeholder="Message opponent..."
                    aria-label="Live match chat input"
                    className="flex-1 min-w-0 rounded border border-light-outline-variant dark:border-dark-outline-variant bg-light-surface-container-lowest dark:bg-dark-surface-container px-2.5 py-1.5 text-body-md"
                  />
                  <button
                    type="submit"
                    className="px-3 py-1.5 rounded bg-light-primary text-light-on-primary text-label-md"
                  >
                    Send
                  </button>
                </form>
              </div>
            )}

            {room.status === 'finished' && (
              <div className="p-gutter-sm rounded bg-light-surface-variant dark:bg-dark-surface-variant border border-light-primary/30">
                <p className="font-headline text-label-lg text-light-on-surface dark:text-dark-on-surface">
                  {room.score} · {room.reason}
                </p>
                <button
                  type="button"
                  onClick={() => {
                    setRoom(null);
                    prevMoveCountRef.current = 0;
                  }}
                  className="mt-2 w-full py-2 rounded bg-light-primary text-light-on-primary font-body text-label-md"
                >
                  Return to Live Lobby
                </button>
              </div>
            )}

            {room.status === 'active' && !isSpectator && (
              <div className="grid grid-cols-2 gap-gutter-xs pt-gutter-xs">
                <button
                  type="button"
                  onClick={() => sendWs('game:offer_draw', { roomId: room.roomId })}
                  className="py-2 rounded border border-light-outline-variant dark:border-dark-outline-variant font-body text-label-md hover:bg-light-surface-container"
                >
                  Offer draw
                </button>
                {!confirmResign ? (
                  <button
                    type="button"
                    onClick={() => setConfirmResign(true)}
                    className="py-2 rounded bg-light-error-container text-light-on-error-container font-body text-label-md hover:bg-light-error hover:text-light-on-error"
                  >
                    Resign
                  </button>
                ) : (
                  <button
                    type="button"
                    onClick={() => {
                      setConfirmResign(false);
                      sendWs('game:resign', { roomId: room.roomId });
                    }}
                    className="py-2 rounded bg-light-error text-light-on-error font-body text-label-md"
                  >
                    Confirm resign
                  </button>
                )}
              </div>
            )}
          </div>
        </aside>
      </div>
    );
  }

  // Live Player Matchmaking & Open Challenges Lobby
  const otherOnlinePlayers = lobby.players.filter((p) => p.id !== clientId);

  return (
    <div className="w-full max-w-[1000px] grid grid-cols-1 lg:grid-cols-[minmax(0,1fr)_360px] gap-gutter-lg items-start">
      <div className="flex flex-col gap-gutter-md">
        <section className="rounded-md bg-light-surface-container-lowest dark:bg-dark-surface-container-low border border-light-outline-variant dark:border-dark-outline-variant p-gutter-lg flex flex-col gap-gutter-md">
          <div className="flex flex-wrap items-center justify-between gap-gutter-sm border-b border-light-outline-variant dark:border-dark-outline-variant pb-gutter-sm">
            <div>
              <p className="font-body text-label-sm text-light-secondary dark:text-dark-secondary">
                Real-Time WebSocket Multiplayer · Server Clocks
              </p>
              <h1 className="font-headline text-title-lg text-light-on-surface dark:text-dark-on-surface">
                Play Live Users Online
              </h1>
            </div>
            <div className="flex items-center gap-2 font-mono text-label-sm tabular-nums text-light-on-surface-variant dark:text-dark-on-surface-variant">
              <span
                className={`inline-block w-2 h-2 rounded-full ${
                  wsStatus === 'connected' ? 'bg-success' : 'bg-amber-500'
                }`}
                aria-hidden="true"
              />
              <span>
                {wsStatus === 'connected'
                  ? `${lobby.onlineCount} online now`
                  : wsStatus === 'connecting'
                  ? 'Connecting...'
                  : 'Reconnecting...'}
              </span>
            </div>
          </div>

          {/* Your Live Player Card (Assigned Non-Reserved Piece Logo) */}
          <form onSubmit={handleSaveName} className="flex flex-wrap items-center justify-between gap-gutter-sm p-gutter-sm rounded bg-light-surface-container-low dark:bg-dark-surface-container border border-light-outline-variant dark:border-dark-outline-variant">
            <div className="flex items-center gap-gutter-sm">
              <PlayerAvatar
                name={displayName}
                pieceLogo={myPieceLogo}
                pieceColor="w"
                sizeClass="w-10 h-10"
                showOnline={wsStatus === 'connected'}
              />
              <div>
                <p className="font-body text-label-sm text-light-on-surface-variant dark:text-dark-on-surface-variant">
                  Your Live Identity · Assigned {myPieceLogo === 'n' ? 'Knight' : myPieceLogo === 'b' ? 'Bishop' : 'Pawn'} Logo
                </p>
                <div className="flex items-center gap-2 mt-0.5">
                  <input
                    type="text"
                    value={displayName}
                    onChange={(e) => setDisplayName(e.target.value)}
                    aria-label="Live display name"
                    maxLength={28}
                    className="rounded border border-light-outline-variant dark:border-dark-outline-variant bg-light-surface-container-lowest dark:bg-dark-surface-container-high px-2 py-1 font-body text-label-md text-light-on-surface dark:text-dark-on-surface"
                  />
                  <button
                    type="submit"
                    className="px-2.5 py-1 rounded border border-light-outline-variant dark:border-dark-outline-variant font-body text-label-sm hover:bg-light-surface-container"
                  >
                    Update
                  </button>
                </div>
              </div>
            </div>
            <span className="font-mono text-title-md font-bold tabular-nums text-light-primary dark:text-dark-primary">
              {userRating} Elo
            </span>
          </form>

          {errorBanner && (
            <div className="rounded border border-light-error bg-light-error-container px-gutter-sm py-2 font-body text-label-md text-light-on-error-container">
              {errorBanner}
            </div>
          )}

          {activeSeek && (
            <div className="rounded border border-light-primary bg-light-surface-variant dark:bg-dark-surface-variant p-gutter-md flex flex-wrap items-center justify-between gap-gutter-sm">
              <div>
                <p className="font-headline text-label-lg text-light-on-surface dark:text-dark-on-surface">
                  Waiting for a live opponent · {activeSeek.timeControlLabel} ({activeSeek.rated ? 'Rated' : 'Unrated'})
                </p>
                <p className="font-mono text-label-md text-light-primary dark:text-dark-primary mt-0.5">
                  Invite Code: <strong>{activeSeek.inviteCode}</strong>
                </p>
              </div>
              <div className="flex items-center gap-gutter-xs">
                <button
                  type="button"
                  onClick={() => copyInviteUrl(activeSeek.inviteCode)}
                  className="px-3 py-1.5 rounded bg-light-primary text-light-on-primary font-body text-label-md whitespace-nowrap"
                >
                  {copiedInvite ? 'Link Copied!' : 'Copy Invite Link'}
                </button>
                <button
                  type="button"
                  onClick={() => sendWs('seek:cancel', {})}
                  className="px-3 py-1.5 rounded border border-light-outline-variant bg-light-surface-container-lowest text-light-on-surface font-body text-label-md"
                >
                  Cancel
                </button>
              </div>
            </div>
          )}

          {/* Open Challenges Feed */}
          <div>
            <div className="flex items-center justify-between mb-gutter-xs">
              <h2 className="font-headline text-title-md text-light-on-surface dark:text-dark-on-surface">
                Open Live Challenges ({lobby.seeks.length})
              </h2>
              <form onSubmit={handleJoinCode} className="flex items-center gap-1">
                <input
                  type="text"
                  value={joinCodeInput}
                  onChange={(e) => setJoinCodeInput(e.target.value.toUpperCase())}
                  placeholder="Invite code..."
                  aria-label="Enter invite code"
                  maxLength={10}
                  className="w-28 rounded border border-light-outline-variant dark:border-dark-outline-variant bg-light-surface-container-lowest dark:bg-dark-surface-container px-2 py-1 font-mono text-label-sm uppercase"
                />
                <button
                  type="submit"
                  className="px-2.5 py-1 rounded bg-light-primary text-light-on-primary font-body text-label-sm whitespace-nowrap"
                >
                  Join Code
                </button>
              </form>
            </div>

            {lobby.seeks.length === 0 ? (
              <div className="rounded border border-dashed border-light-outline-variant dark:border-dark-outline-variant p-gutter-md text-center">
                <p className="font-body text-body-md text-light-on-surface-variant dark:text-dark-on-surface-variant">
                  No open challenges yet. Click <strong>Find Live Opponent</strong> or <strong>Create Private Invite</strong> to share a match link with another player!
                </p>
              </div>
            ) : (
              <div className="flex flex-col gap-gutter-xs">
                {lobby.seeks.map((seek) => {
                  const isMine = seek.creatorId === clientId;
                  return (
                    <div
                      key={seek.seekId}
                      className="px-gutter-md py-gutter-sm rounded border border-light-outline-variant dark:border-dark-outline-variant bg-light-surface-container-low dark:bg-dark-surface-container flex items-center justify-between gap-gutter-sm"
                    >
                      <div className="flex items-center gap-gutter-sm min-w-0">
                        <PlayerAvatar
                          name={seek.creatorName}
                          pieceLogo={seek.creatorPiece}
                          sizeClass="w-9 h-9"
                          showOnline
                        />
                        <div className="min-w-0">
                          <p className="font-headline text-label-lg text-light-on-surface dark:text-dark-on-surface truncate">
                            {seek.creatorName}{' '}
                            <span className="font-mono text-label-sm opacity-75">
                              ({seek.creatorRating})
                            </span>
                          </p>
                          <p className="font-body text-label-sm text-light-on-surface-variant dark:text-dark-on-surface-variant">
                            {seek.timeControlLabel} · {seek.rated ? 'Rated' : 'Unrated'} · Code {seek.inviteCode}
                          </p>
                        </div>
                      </div>
                      {isMine ? (
                        <button
                          type="button"
                          onClick={() => sendWs('seek:cancel', {})}
                          className="px-3 py-1.5 rounded border border-light-outline-variant font-body text-label-sm"
                        >
                          Cancel Seek
                        </button>
                      ) : (
                        <button
                          type="button"
                          onClick={() => sendWs('match:join_seek', { seekId: seek.seekId })}
                          className="px-3 py-1.5 rounded bg-light-primary text-light-on-primary font-body text-label-md whitespace-nowrap"
                        >
                          Accept &amp; Play
                        </button>
                      )}
                    </div>
                  );
                })}
              </div>
            )}
          </div>

          {/* Connected Players & Spectate Active Games */}
          <div className="grid grid-cols-1 sm:grid-cols-2 gap-gutter-sm pt-gutter-xs">
            <div className="rounded border border-light-outline-variant dark:border-dark-outline-variant p-gutter-sm">
              <p className="font-headline text-label-md text-light-on-surface dark:text-dark-on-surface mb-1.5">
                Other Live Players ({otherOnlinePlayers.length})
              </p>
              {otherOnlinePlayers.length === 0 ? (
                <p className="font-body text-label-sm text-light-on-surface-variant dark:text-dark-on-surface-variant">
                  Open another tab or share your invite link to play live head-to-head.
                </p>
              ) : (
                <div className="flex flex-col gap-1 max-h-[120px] overflow-y-auto">
                  {otherOnlinePlayers.map((p) => (
                    <div key={p.id} className="flex items-center justify-between gap-2 text-label-sm">
                      <span className="flex items-center gap-1.5 truncate">
                        <PlayerAvatar
                          name={p.name}
                          pieceLogo={p.pieceLogo}
                          sizeClass="w-6 h-6"
                          showOnline={false}
                        />
                        <span className="truncate">{p.name}</span>
                      </span>
                      <span className="font-mono tabular-nums opacity-75">{p.rating}</span>
                    </div>
                  ))}
                </div>
              )}
            </div>

            <div className="rounded border border-light-outline-variant dark:border-dark-outline-variant p-gutter-sm">
              <p className="font-headline text-label-md text-light-on-surface dark:text-dark-on-surface mb-1.5">
                Active Live Matches ({lobby.activeRooms.length})
              </p>
              {lobby.activeRooms.length === 0 ? (
                <p className="font-body text-label-sm text-light-on-surface-variant dark:text-dark-on-surface-variant">
                  No live user matches currently in progress.
                </p>
              ) : (
                <div className="flex flex-col gap-1 max-h-[120px] overflow-y-auto">
                  {lobby.activeRooms.map((r) => (
                    <div key={r.roomId} className="flex items-center justify-between gap-2 text-label-sm">
                      <span className="truncate">
                        {r.whiteName} vs {r.blackName}
                      </span>
                      <button
                        type="button"
                        onClick={() => sendWs('match:spectate', { roomId: r.roomId })}
                        className="px-2 py-0.5 rounded bg-light-surface-variant text-light-primary font-semibold shrink-0"
                      >
                        Watch
                      </button>
                    </div>
                  ))}
                </div>
              )}
            </div>
          </div>
        </section>
      </div>

      {/* Right Setup Card */}
      <aside className="rounded-md bg-light-surface-container-lowest dark:bg-dark-surface-container-low border border-light-outline-variant dark:border-dark-outline-variant p-gutter-lg flex flex-col gap-gutter-md">
        <div>
          <p className="font-body text-label-sm text-light-secondary dark:text-dark-secondary">
            Live Match Setup
          </p>
          <h2 className="font-headline text-title-md text-light-on-surface dark:text-dark-on-surface">
            Challenge a Real Player
          </h2>
        </div>

        <div>
          <p className="font-body text-label-md text-light-on-surface-variant dark:text-dark-on-surface-variant mb-gutter-xs">
            Time Control
          </p>
          <div className="grid grid-cols-2 gap-gutter-xs">
            {TIME_CONTROLS.map((tc) => (
              <button
                key={tc.id}
                type="button"
                onClick={() => setSelectedTc(tc)}
                className={`px-gutter-sm py-gutter-xs rounded border text-left transition-colors ${
                  selectedTc.id === tc.id
                    ? 'bg-light-surface-variant dark:bg-dark-surface-variant border-light-primary dark:border-dark-primary text-light-primary dark:text-dark-primary'
                    : 'bg-light-surface-container-low dark:bg-dark-surface-container border-light-outline-variant dark:border-dark-outline-variant'
                }`}
              >
                <p className="font-headline text-label-md">{tc.label}</p>
                <p className="font-mono text-label-sm opacity-80">{tc.description}</p>
              </button>
            ))}
          </div>
        </div>

        <div className="grid grid-cols-3 gap-1 p-1 rounded bg-light-surface-container dark:bg-dark-surface-container border border-light-outline-variant dark:border-dark-outline-variant">
          {(['w', 'random', 'b'] as const).map((opt) => (
            <button
              key={opt}
              type="button"
              onClick={() => setSideChoice(opt)}
              className={`py-1.5 rounded-sm font-body text-label-md ${
                sideChoice === opt
                  ? 'bg-light-surface-container-lowest dark:bg-dark-surface-container-high font-semibold shadow-sm'
                  : 'text-light-on-surface-variant dark:text-dark-on-surface-variant'
              }`}
            >
              {opt === 'w' ? 'White' : opt === 'b' ? 'Black' : 'Random'}
            </button>
          ))}
        </div>

        <div className="grid grid-cols-2 gap-1 p-1 rounded bg-light-surface-container dark:bg-dark-surface-container border border-light-outline-variant dark:border-dark-outline-variant">
          <button
            type="button"
            onClick={() => setRated(true)}
            className={`py-1.5 rounded-sm font-body text-label-md ${
              rated
                ? 'bg-light-surface-container-lowest dark:bg-dark-surface-container-high font-semibold shadow-sm'
                : 'text-light-on-surface-variant dark:text-dark-on-surface-variant'
            }`}
          >
            Rated
          </button>
          <button
            type="button"
            onClick={() => setRated(false)}
            className={`py-1.5 rounded-sm font-body text-label-md ${
              !rated
                ? 'bg-light-surface-container-lowest dark:bg-dark-surface-container-high font-semibold shadow-sm'
                : 'text-light-on-surface-variant dark:text-dark-on-surface-variant'
            }`}
          >
            Unrated
          </button>
        </div>

        <div className="flex flex-col gap-gutter-xs">
          <button
            type="button"
            disabled={wsStatus !== 'connected'}
            onClick={handleQuickFind}
            className="w-full py-2.5 px-gutter-md min-h-[44px] rounded bg-light-primary text-light-on-primary font-headline text-label-lg hover:bg-light-primary-container disabled:opacity-50 transition-colors"
          >
            Find Live Opponent
          </button>
          <button
            type="button"
            disabled={wsStatus !== 'connected'}
            onClick={() => handleCreateChallenge(true)}
            className="w-full py-2 px-gutter-md min-h-[40px] rounded border border-light-primary dark:border-dark-primary text-light-primary dark:text-dark-primary font-headline text-label-md hover:bg-light-surface-variant disabled:opacity-50 transition-colors"
          >
            Create Private Invite Link
          </button>
        </div>
      </aside>
    </div>
  );
};
