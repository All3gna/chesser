import React, { useEffect, useMemo, useRef, useState } from 'react';
import { Chess, Color } from 'chess.js';
import {
  generateGmReply,
  getGmWelcomeMessage,
  GM_CHAT_QUICK_PROMPTS,
  GmChatMessage,
} from '../data/gmChatData';
import {
  GM_ROSTER,
  isAll3gnaBot,
  PlayerProfile,
  TIME_CONTROLS,
  TimeControl,
} from '../data/matchData';
import { pickBestMove } from '../engine/chessBot';
import { playChessSound } from '../utils/sound';
import { Chessboard } from './Chessboard';
import { PlayerAvatar } from './PlayerAvatar';
import { AppSettings } from './SettingsModal';

interface PlayGmViewProps {
  settings: AppSettings;
  userRating: number;
  onStartGmMatch: (options: {
    opponent: PlayerProfile;
    timeControl: TimeControl;
    rated: boolean;
    color: Color;
  }) => void;
  onAnalyzeGame: (moves: string[], label: string) => void;
}

export const PlayGmView: React.FC<PlayGmViewProps> = ({
  settings,
  userRating,
  onStartGmMatch,
  onAnalyzeGame,
}) => {
  const [mode, setMode] = useState<'challenge' | 'arena'>('challenge');

  // Challenge mode state
  const [selectedGm, setSelectedGm] = useState<PlayerProfile>(
    GM_ROSTER.find((g) => g.id === 'all3gna') ?? GM_ROSTER[0]
  );
  const [selectedTc, setSelectedTc] = useState<TimeControl>(TIME_CONTROLS[1]);
  const [sideChoice, setSideChoice] = useState<'w' | 'b' | 'random'>('w');
  const [rated, setRated] = useState<boolean>(true);

  // Per-GM Personality Chat state
  const [chatByGmId, setChatByGmId] = useState<Record<string, GmChatMessage[]>>(() => {
    const initial: Record<string, GmChatMessage[]> = {};
    for (const gm of GM_ROSTER) {
      initial[gm.id] = [getGmWelcomeMessage(gm)];
    }
    return initial;
  });
  const [chatInput, setChatInput] = useState<string>('');
  const chatScrollRef = useRef<HTMLDivElement | null>(null);

  // GM vs GM Exhibition Arena state
  const [whiteGmId, setWhiteGmId] = useState<string>(
    GM_ROSTER.find((g) => g.id === 'all3gna')?.id ?? GM_ROSTER[0].id
  );
  const [blackGmId, setBlackGmId] = useState<string>(
    GM_ROSTER.find((g) => g.id === 'gm-magnus')?.id ?? GM_ROSTER[1]?.id ?? GM_ROSTER[0].id
  );
  const [arenaFen, setArenaFen] = useState<string>(() => new Chess().fen());
  const [arenaMoves, setArenaMoves] = useState<string[]>([]);
  const [arenaLastMove, setArenaLastMove] = useState<{ from: string; to: string } | null>(null);
  const [arenaRunning, setArenaRunning] = useState<boolean>(false);
  const [arenaResult, setArenaResult] = useState<string | null>(null);

  const whiteGm = GM_ROSTER.find((g) => g.id === whiteGmId) ?? GM_ROSTER[0];
  const blackGm = GM_ROSTER.find((g) => g.id === blackGmId) ?? GM_ROSTER[1] ?? GM_ROSTER[0];

  const arenaChess = useMemo(() => new Chess(arenaFen), [arenaFen]);

  useEffect(() => {
    if (mode !== 'arena' || !arenaRunning || arenaResult) return;

    const timer = window.setTimeout(() => {
      const board = new Chess(arenaFen);
      if (board.isGameOver()) {
        setArenaRunning(false);
        if (board.isCheckmate()) {
          setArenaResult(board.turn() === 'w' ? '0–1 · Black wins by checkmate' : '1–0 · White wins by checkmate');
        } else {
          setArenaResult('½–½ · Drawn game');
        }
        return;
      }

      const activeGm = board.turn() === 'w' ? whiteGm : blackGm;
      const move = pickBestMove(arenaFen, {
        depth: Math.min(2, activeGm.botDepth),
        rating: activeGm.rating,
        style: activeGm.engineStyle,
      });
      if (!move) {
        setArenaRunning(false);
        setArenaResult('½–½ · Game concluded');
        return;
      }

      const nextBoard = new Chess(arenaFen);
      const res = nextBoard.move(move);
      if (res) {
        setArenaFen(nextBoard.fen());
        setArenaMoves((prev) => [...prev, res.san]);
        setArenaLastMove({ from: res.from, to: res.to });
        playChessSound(res.captured ? 'capture' : 'move', settings.soundEnabled);

        if (nextBoard.isGameOver()) {
          setArenaRunning(false);
          if (nextBoard.isCheckmate()) {
            setArenaResult(
              nextBoard.turn() === 'w'
                ? `0–1 · GM ${blackGm.name} wins by checkmate`
                : `1–0 · GM ${whiteGm.name} wins by checkmate`
            );
          } else {
            setArenaResult('½–½ · Draw');
          }
        } else if (arenaMoves.length >= 119) {
          setArenaRunning(false);
          setArenaResult('½–½ · Exhibition capped at 60 moves');
        }
      }
    }, 260);

    return () => window.clearTimeout(timer);
  }, [mode, arenaRunning, arenaResult, arenaFen, whiteGm, blackGm, settings.soundEnabled, arenaMoves.length]);

  const resetArena = (autoStart = false) => {
    setArenaFen(new Chess().fen());
    setArenaMoves([]);
    setArenaLastMove(null);
    setArenaResult(null);
    setArenaRunning(autoStart);
  };

  const activeChatMessages = chatByGmId[selectedGm.id] ?? [getGmWelcomeMessage(selectedGm)];

  useEffect(() => {
    if (chatScrollRef.current) {
      chatScrollRef.current.scrollTop = chatScrollRef.current.scrollHeight;
    }
  }, [activeChatMessages.length, selectedGm.id]);

  const sendMessageToSelectedGm = (rawText: string) => {
    const trimmed = rawText.trim();
    if (!trimmed) return;
    const timestamp = new Date().toLocaleTimeString('en-US', {
      hour: '2-digit',
      minute: '2-digit',
      hour12: false,
    });

    setChatByGmId((prev) => {
      const existing = prev[selectedGm.id] ?? [getGmWelcomeMessage(selectedGm)];
      const userMsg: GmChatMessage = {
        id: `u-${Date.now()}-${Math.random().toString(36).slice(2, 6)}`,
        sender: 'Elena Vance',
        isUser: true,
        text: trimmed,
        timestamp,
      };
      const botReplyText = generateGmReply(
        selectedGm,
        trimmed,
        userRating,
        existing.filter((m) => m.isUser).length
      );
      const botMsg: GmChatMessage = {
        id: `b-${Date.now()}-${Math.random().toString(36).slice(2, 6)}`,
        sender: `GM ${selectedGm.name}`,
        isUser: false,
        text: botReplyText,
        timestamp,
      };
      return {
        ...prev,
        [selectedGm.id]: [...existing, userMsg, botMsg],
      };
    });
    setChatInput('');
  };

  const renderGmName = (gm: PlayerProfile, sizeClass = 'text-title-md') => (
    <span
      className={`${
        isAll3gnaBot(gm.id) || isAll3gnaBot(gm.name)
          ? `font-all3gna ${sizeClass} text-light-primary dark:text-dark-primary`
          : `font-headline ${sizeClass} text-light-on-surface dark:text-dark-on-surface`
      } truncate`}
    >
      {gm.name}
    </span>
  );

  return (
    <div className="w-full max-w-[1040px] flex flex-col gap-gutter-lg">
      {/* Header & Mode Switch */}
      <header className="flex flex-wrap items-center justify-between gap-gutter-md rounded-md bg-light-surface-container-lowest dark:bg-dark-surface-container-low border border-light-outline-variant dark:border-dark-outline-variant p-gutter-lg">
        <div>
          <p className="font-body text-label-sm text-light-secondary dark:text-dark-secondary">
            Grandmaster Roster · All Bots Titled GM
          </p>
          <h1 className="font-headline text-headline-md text-light-on-surface dark:text-dark-on-surface">
            Play GM &amp; <span className="font-all3gna text-light-primary dark:text-dark-primary">All 3gna</span> Arena
          </h1>
          <p className="font-body text-body-md text-light-on-surface-variant dark:text-dark-on-surface-variant mt-0.5">
            Challenge any ranked Grandmaster from #1 Jesus and #2 Magnus Carlsen to #3{' '}
            <span className="font-all3gna text-light-on-surface dark:text-dark-on-surface">All 3gna</span>, or pit any two GMs against each other.
          </p>
        </div>

        <div
          role="tablist"
          aria-label="Play GM mode"
          className="flex items-center gap-1 p-1 rounded bg-light-surface-container dark:bg-dark-surface-container border border-light-outline-variant dark:border-dark-outline-variant"
        >
          <button
            type="button"
            role="tab"
            aria-selected={mode === 'challenge'}
            onClick={() => {
              setArenaRunning(false);
              setMode('challenge');
            }}
            className={`px-3 py-1.5 rounded-sm font-body text-label-lg transition-colors whitespace-nowrap ${
              mode === 'challenge'
                ? 'bg-light-surface-container-lowest dark:bg-dark-surface-container-high text-light-on-surface dark:text-dark-on-surface font-semibold shadow-sm'
                : 'text-light-on-surface-variant dark:text-dark-on-surface-variant'
            }`}
          >
            Play vs GM
          </button>
          <button
            type="button"
            role="tab"
            aria-selected={mode === 'arena'}
            onClick={() => setMode('arena')}
            className={`px-3 py-1.5 rounded-sm font-body text-label-lg transition-colors whitespace-nowrap ${
              mode === 'arena'
                ? 'bg-light-surface-container-lowest dark:bg-dark-surface-container-high text-light-on-surface dark:text-dark-on-surface font-semibold shadow-sm'
                : 'text-light-on-surface-variant dark:text-dark-on-surface-variant'
            }`}
          >
            GM vs GM Arena
          </button>
        </div>
      </header>

      {mode === 'challenge' ? (
        <div className="grid grid-cols-1 lg:grid-cols-[minmax(0,1fr)_360px] gap-gutter-lg items-start">
          {/* Ranked GM Grid + Grandmaster Lounge Chat */}
          <div className="flex flex-col gap-gutter-md">
            <section aria-label="Grandmaster bots roster" className="grid grid-cols-1 sm:grid-cols-2 gap-gutter-sm">
              {GM_ROSTER.map((gm) => {
                const isSelected = selectedGm.id === gm.id;
                const isAll3gna = isAll3gnaBot(gm.id);
                return (
                  <button
                    key={gm.id}
                    type="button"
                    onClick={() => setSelectedGm(gm)}
                    className={`p-gutter-md rounded-md border text-left transition-colors flex flex-col gap-gutter-sm ${
                      isSelected
                        ? 'bg-light-surface-variant dark:bg-dark-surface-variant border-light-primary dark:border-dark-primary'
                        : 'bg-light-surface-container-lowest dark:bg-dark-surface-container-low border-light-outline-variant dark:border-dark-outline-variant hover:bg-light-surface-container-low dark:hover:bg-dark-surface-container'
                    }`}
                  >
                    <div className="flex items-start justify-between gap-gutter-sm">
                      <div className="flex items-center gap-gutter-sm min-w-0">
                        <PlayerAvatar
                          src={gm.avatar}
                          name={gm.name}
                          pieceLogo={gm.pieceLogo}
                          sizeClass="w-11 h-11"
                          roundedClass="rounded"
                          showOnline
                        />
                        <div className="min-w-0">
                          <div className="flex items-center gap-1.5">
                            <span className="px-1.5 py-0.5 rounded-sm bg-light-secondary-container text-light-on-secondary-container font-mono text-label-sm font-bold shrink-0">
                              {gm.title}
                            </span>
                            {renderGmName(gm, isAll3gna ? 'text-title-lg' : 'text-title-md')}
                          </div>
                          <p className="font-body text-label-sm text-light-on-surface-variant dark:text-dark-on-surface-variant mt-0.5">
                            Rank #{gm.gmRank} · {gm.badgeLabel}
                          </p>
                        </div>
                      </div>
                      <span className="font-mono text-title-md font-bold text-light-primary dark:text-dark-primary tabular-nums shrink-0">
                        {gm.rating}
                      </span>
                    </div>

                    <p className="font-body text-label-md text-light-on-surface-variant dark:text-dark-on-surface-variant line-clamp-2">
                      {gm.style}
                    </p>
                  </button>
                );
              })}
            </section>

            {/* Grandmaster Personality Chat */}
            <section
              aria-label="Chat with Grandmaster bots"
              className="rounded-md bg-light-surface-container-lowest dark:bg-dark-surface-container-low border border-light-outline-variant dark:border-dark-outline-variant p-gutter-md flex flex-col gap-gutter-sm"
            >
              <div className="flex flex-wrap items-center justify-between gap-gutter-sm border-b border-light-outline-variant dark:border-dark-outline-variant pb-gutter-xs">
                <div className="flex items-center gap-2 min-w-0">
                  <span
                    className="material-symbols-outlined text-[20px] text-light-primary dark:text-dark-primary shrink-0"
                    aria-hidden="true"
                  >
                    chat
                  </span>
                  <h2 className="font-headline text-title-md text-light-on-surface dark:text-dark-on-surface truncate">
                    Chat with GM{' '}
                    <span
                      className={
                        isAll3gnaBot(selectedGm.id)
                          ? 'font-all3gna text-light-primary dark:text-dark-primary'
                          : ''
                      }
                    >
                      {selectedGm.name}
                    </span>
                  </h2>
                </div>

                {/* Quick Switch for Headline Personality Bots */}
                <div className="flex items-center gap-1 flex-wrap">
                  {GM_ROSTER.slice(0, 3).map((headlineGm) => {
                    const active = selectedGm.id === headlineGm.id;
                    return (
                      <button
                        key={headlineGm.id}
                        type="button"
                        onClick={() => setSelectedGm(headlineGm)}
                        className={`px-2 py-1 rounded text-label-sm transition-colors ${
                          active
                            ? 'bg-light-primary text-light-on-primary font-semibold'
                            : 'bg-light-surface-container dark:bg-dark-surface-container text-light-on-surface-variant dark:text-dark-on-surface-variant hover:text-light-on-surface'
                        } ${isAll3gnaBot(headlineGm.id) ? 'font-all3gna' : 'font-body'}`}
                      >
                        {headlineGm.name}
                      </button>
                    );
                  })}
                </div>
              </div>

              <div
                ref={chatScrollRef}
                role="log"
                aria-label={`Conversation with GM ${selectedGm.name}`}
                className="h-[200px] overflow-y-auto rounded border border-light-outline-variant dark:border-dark-outline-variant bg-light-surface-container-low dark:bg-dark-surface-container p-gutter-sm flex flex-col gap-gutter-xs"
              >
                {activeChatMessages.map((msg) => (
                  <div
                    key={msg.id}
                    className={`flex flex-col max-w-[88%] rounded px-gutter-sm py-1.5 ${
                      msg.isUser
                        ? 'self-end bg-light-primary text-light-on-primary'
                        : 'self-start bg-light-surface-container-lowest dark:bg-dark-surface-container-high border border-light-outline-variant dark:border-dark-outline-variant text-light-on-surface dark:text-dark-on-surface'
                    }`}
                  >
                    <div className="flex items-center justify-between gap-3 mb-0.5">
                      <span
                        className={`text-label-sm font-semibold ${
                          !msg.isUser && isAll3gnaBot(selectedGm.id)
                            ? 'font-all3gna text-light-primary dark:text-dark-primary'
                            : 'font-body opacity-85'
                        }`}
                      >
                        {msg.sender}
                      </span>
                      <span className="font-mono text-[10px] opacity-70 tabular-nums">
                        {msg.timestamp}
                      </span>
                    </div>
                    <p className="font-body text-body-md leading-snug">{msg.text}</p>
                  </div>
                ))}
              </div>

              {/* Quick Prompts */}
              <div className="flex flex-wrap gap-1.5">
                {GM_CHAT_QUICK_PROMPTS.map((prompt) => (
                  <button
                    key={prompt}
                    type="button"
                    onClick={() => sendMessageToSelectedGm(prompt)}
                    className="px-2 py-1 rounded border border-light-outline-variant dark:border-dark-outline-variant bg-light-surface-container-low dark:bg-dark-surface-container font-body text-label-sm text-light-on-surface-variant dark:text-dark-on-surface-variant hover:text-light-on-surface dark:hover:text-dark-on-surface hover:border-light-primary transition-colors"
                  >
                    {prompt}
                  </button>
                ))}
              </div>

              <form
                onSubmit={(e) => {
                  e.preventDefault();
                  sendMessageToSelectedGm(chatInput);
                }}
                className="flex items-center gap-gutter-xs"
              >
                <input
                  type="text"
                  value={chatInput}
                  onChange={(e) => setChatInput(e.target.value)}
                  placeholder={`Ask GM ${selectedGm.name} about openings, endgames, or challenge...`}
                  aria-label="Message Grandmaster bot"
                  className="flex-1 min-w-0 rounded border border-light-outline-variant dark:border-dark-outline-variant bg-light-surface-container-lowest dark:bg-dark-surface-container px-gutter-sm py-gutter-xs font-body text-body-md text-light-on-surface dark:text-dark-on-surface focus:border-light-primary focus:outline-none focus:ring-1 focus:ring-light-primary"
                />
                <button
                  type="submit"
                  disabled={!chatInput.trim()}
                  className="px-gutter-md py-gutter-xs min-h-[38px] rounded bg-light-primary text-light-on-primary font-body text-label-lg hover:bg-light-primary-container disabled:opacity-45 transition-colors whitespace-nowrap"
                >
                  Send
                </button>
              </form>
            </section>
          </div>

          {/* Match Launch Card */}
          <aside className="rounded-md bg-light-surface-container-lowest dark:bg-dark-surface-container-low border border-light-outline-variant dark:border-dark-outline-variant p-gutter-lg flex flex-col gap-gutter-md">
            <div className="border-b border-light-outline-variant dark:border-dark-outline-variant pb-gutter-sm">
              <p className="font-body text-label-sm text-light-on-surface-variant dark:text-dark-on-surface-variant">
                Selected Grandmaster Opponent
              </p>
              <div className="flex items-center justify-between gap-2 mt-1">
                <div className="flex items-center gap-2 min-w-0">
                  <PlayerAvatar
                    src={selectedGm.avatar}
                    name={selectedGm.name}
                    pieceLogo={selectedGm.pieceLogo}
                    sizeClass="w-8 h-8"
                    roundedClass="rounded"
                    showOnline={false}
                  />
                  <span className="px-1.5 py-0.5 rounded-sm bg-light-secondary-container text-light-on-secondary-container font-mono text-label-sm font-bold">
                    GM
                  </span>
                  {renderGmName(selectedGm, 'text-title-lg')}
                </div>
                <span className="font-mono text-title-md font-bold tabular-nums text-light-primary dark:text-dark-primary">
                  {selectedGm.rating}
                </span>
              </div>
              <p className="font-body text-label-sm text-light-on-surface-variant dark:text-dark-on-surface-variant mt-1">
                Your Blitz Rating: <span className="font-mono font-bold tabular-nums">{userRating}</span>
              </p>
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

            <div>
              <p className="font-body text-label-md text-light-on-surface-variant dark:text-dark-on-surface-variant mb-gutter-xs">
                Play As
              </p>
              <div className="grid grid-cols-3 gap-1 p-1 rounded bg-light-surface-container dark:bg-dark-surface-container border border-light-outline-variant dark:border-dark-outline-variant">
                {(['w', 'random', 'b'] as const).map((opt) => (
                  <button
                    key={opt}
                    type="button"
                    onClick={() => setSideChoice(opt)}
                    className={`py-1.5 rounded-sm font-body text-label-md transition-colors ${
                      sideChoice === opt
                        ? 'bg-light-surface-container-lowest dark:bg-dark-surface-container-high text-light-on-surface dark:text-dark-on-surface shadow-sm font-semibold'
                        : 'text-light-on-surface-variant dark:text-dark-on-surface-variant'
                    }`}
                  >
                    {opt === 'w' ? 'White' : opt === 'b' ? 'Black' : 'Random'}
                  </button>
                ))}
              </div>
            </div>

            <div className="grid grid-cols-2 gap-1 p-1 rounded bg-light-surface-container dark:bg-dark-surface-container border border-light-outline-variant dark:border-dark-outline-variant">
              <button
                type="button"
                onClick={() => setRated(true)}
                className={`py-1.5 rounded-sm font-body text-label-md ${
                  rated
                    ? 'bg-light-surface-container-lowest dark:bg-dark-surface-container-high text-light-on-surface dark:text-dark-on-surface shadow-sm font-semibold'
                    : 'text-light-on-surface-variant dark:text-dark-on-surface-variant'
                }`}
              >
                Rated Match
              </button>
              <button
                type="button"
                onClick={() => setRated(false)}
                className={`py-1.5 rounded-sm font-body text-label-md ${
                  !rated
                    ? 'bg-light-surface-container-lowest dark:bg-dark-surface-container-high text-light-on-surface dark:text-dark-on-surface shadow-sm font-semibold'
                    : 'text-light-on-surface-variant dark:text-dark-on-surface-variant'
                }`}
              >
                Unrated Practice
              </button>
            </div>

            <button
              type="button"
              onClick={() => {
                const resolvedColor: Color =
                  sideChoice === 'random'
                    ? Math.random() < 0.5
                      ? 'w'
                      : 'b'
                    : sideChoice;
                onStartGmMatch({
                  opponent: selectedGm,
                  timeControl: selectedTc,
                  rated,
                  color: resolvedColor,
                });
              }}
              className="w-full py-2.5 px-gutter-md min-h-[44px] rounded bg-light-primary text-light-on-primary font-headline text-label-lg hover:bg-light-primary-container transition-colors"
            >
              Play vs GM {selectedGm.name}
            </button>
          </aside>
        </div>
      ) : (
        /* GM vs GM Exhibition Arena */
        <div className="grid grid-cols-1 lg:grid-cols-[minmax(0,1fr)_360px] gap-gutter-lg items-start">
          <section className="flex flex-col gap-gutter-sm w-full max-w-[560px] mx-auto">
            <div className="flex items-center justify-between px-gutter-md py-gutter-sm rounded-md bg-light-surface-container-lowest dark:bg-dark-surface-container-low border border-light-outline-variant dark:border-dark-outline-variant">
              <div className="flex items-center gap-2 min-w-0">
                <PlayerAvatar
                  src={blackGm.avatar}
                  name={blackGm.name}
                  pieceLogo={blackGm.pieceLogo}
                  pieceColor="b"
                  sizeClass="w-8 h-8"
                  showOnline={false}
                />
                <span className="px-1.5 py-0.5 rounded-sm bg-light-secondary-container text-light-on-secondary-container font-mono text-label-sm font-bold">
                  GM
                </span>
                {renderGmName(blackGm)}
              </div>
              <span className="font-mono text-label-md tabular-nums text-light-on-surface-variant dark:text-dark-on-surface-variant">
                {blackGm.rating}
              </span>
            </div>

            <Chessboard
              fen={arenaFen}
              interactive={false}
              lastMove={arenaLastMove}
              showCoordinates={settings.showCoordinates}
              showLegalMoves={false}
              onMove={() => false}
            />

            <div className="flex items-center justify-between px-gutter-md py-gutter-sm rounded-md bg-light-surface-container-lowest dark:bg-dark-surface-container-low border border-light-outline-variant dark:border-dark-outline-variant">
              <div className="flex items-center gap-2 min-w-0">
                <PlayerAvatar
                  src={whiteGm.avatar}
                  name={whiteGm.name}
                  pieceLogo={whiteGm.pieceLogo}
                  pieceColor="w"
                  sizeClass="w-8 h-8"
                  showOnline={false}
                />
                <span className="px-1.5 py-0.5 rounded-sm bg-light-secondary-container text-light-on-secondary-container font-mono text-label-sm font-bold">
                  GM
                </span>
                {renderGmName(whiteGm)}
              </div>
              <span className="font-mono text-label-md tabular-nums text-light-on-surface-variant dark:text-dark-on-surface-variant">
                {whiteGm.rating}
              </span>
            </div>
          </section>

          <aside className="rounded-md bg-light-surface-container-lowest dark:bg-dark-surface-container-low border border-light-outline-variant dark:border-dark-outline-variant p-gutter-lg flex flex-col gap-gutter-md">
            <div>
              <label
                htmlFor="arena-white-gm"
                className="block font-body text-label-sm text-light-on-surface-variant dark:text-dark-on-surface-variant mb-1"
              >
                White Grandmaster
              </label>
              <select
                id="arena-white-gm"
                value={whiteGmId}
                onChange={(e) => {
                  setWhiteGmId(e.target.value);
                  resetArena(false);
                }}
                className="w-full rounded border border-light-outline-variant dark:border-dark-outline-variant bg-light-surface-container-low dark:bg-dark-surface-container px-gutter-sm py-1.5 font-body text-body-md text-light-on-surface dark:text-dark-on-surface"
              >
                {GM_ROSTER.map((gm) => (
                  <option key={gm.id} value={gm.id}>
                    #{gm.gmRank} GM {gm.name} ({gm.rating})
                  </option>
                ))}
              </select>
            </div>

            <div>
              <label
                htmlFor="arena-black-gm"
                className="block font-body text-label-sm text-light-on-surface-variant dark:text-dark-on-surface-variant mb-1"
              >
                Black Grandmaster
              </label>
              <select
                id="arena-black-gm"
                value={blackGmId}
                onChange={(e) => {
                  setBlackGmId(e.target.value);
                  resetArena(false);
                }}
                className="w-full rounded border border-light-outline-variant dark:border-dark-outline-variant bg-light-surface-container-low dark:bg-dark-surface-container px-gutter-sm py-1.5 font-body text-body-md text-light-on-surface dark:text-dark-on-surface"
              >
                {GM_ROSTER.map((gm) => (
                  <option key={gm.id} value={gm.id}>
                    #{gm.gmRank} GM {gm.name} ({gm.rating})
                  </option>
                ))}
              </select>
            </div>

            <div className="grid grid-cols-2 gap-gutter-xs">
              <button
                type="button"
                onClick={() => {
                  if (arenaResult) {
                    resetArena(true);
                  } else {
                    setArenaRunning((r) => !r);
                  }
                }}
                className="py-2 px-gutter-md rounded bg-light-primary text-light-on-primary font-headline text-label-md hover:bg-light-primary-container transition-colors"
              >
                {arenaRunning ? 'Pause Match' : arenaMoves.length === 0 ? 'Start GM Match' : 'Resume Match'}
              </button>
              <button
                type="button"
                onClick={() => resetArena(false)}
                className="py-2 px-gutter-md rounded border border-light-outline-variant dark:border-dark-outline-variant bg-light-surface-container-low dark:bg-dark-surface-container font-body text-label-md"
              >
                Reset Board
              </button>
            </div>

            {arenaResult && (
              <div className="rounded border border-light-primary/30 bg-light-surface-variant dark:bg-dark-surface-variant px-gutter-sm py-2 font-headline text-label-md text-light-primary dark:text-dark-primary">
                {arenaResult}
              </div>
            )}

            <div className="h-[190px] overflow-y-auto rounded border border-light-outline-variant dark:border-dark-outline-variant bg-light-surface-container-low dark:bg-dark-surface-container p-gutter-sm font-mono text-mono-md tabular-nums">
              {arenaMoves.length === 0 ? (
                <p className="font-body text-body-md text-light-on-surface-variant dark:text-dark-on-surface-variant">
                  Select any two Grandmasters above and press Start GM Match to watch them play{' '}
                  {arenaChess.turn() === 'w' ? 'from move 1.' : '.'}
                </p>
              ) : (
                <div className="flex flex-wrap gap-x-2 gap-y-1">
                  {arenaMoves.map((san, idx) => (
                    <span key={idx}>
                      {idx % 2 === 0 ? `${Math.floor(idx / 2) + 1}. ` : ''}
                      {san}
                    </span>
                  ))}
                </div>
              )}
            </div>

            {arenaMoves.length >= 4 && (
              <button
                type="button"
                onClick={() =>
                  onAnalyzeGame(arenaMoves, `GM ${whiteGm.name} vs GM ${blackGm.name}`)
                }
                className="w-full py-2 px-gutter-md rounded border border-light-primary dark:border-dark-primary text-light-primary dark:text-dark-primary font-headline text-label-md hover:bg-light-surface-variant dark:hover:bg-dark-surface-variant transition-colors"
              >
                Analyze Exhibition in Game Review
              </button>
            )}
          </aside>
        </div>
      )}
    </div>
  );
};
