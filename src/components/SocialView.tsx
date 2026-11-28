import React, { useEffect, useMemo, useRef, useState } from 'react';
import {
  GlobalChatChannel,
  GlobalChatMessage,
  isAll3gnaBot,
  OpponentCategory,
  OPPONENTS,
  PlayerProfile,
} from '../data/matchData';
import { containsOffensiveLanguage } from '../utils/offensiveFilter';
import { PlayerAvatar } from './PlayerAvatar';
import type { AppSettings } from './SettingsModal';

interface SocialViewProps {
  onChallengeOpponent: (profile: PlayerProfile, rated: boolean) => void;
  userRating?: number;
  userName?: string;
  settings?: AppSettings;
  onNavigatePlayGm?: () => void;
}

const CATEGORY_TABS: Array<{ id: 'all' | OpponentCategory; label: string }> = [
  { id: 'all', label: 'All Players & Engines' },
  { id: 'best_engines', label: 'Best of Best Engines' },
  { id: 'beta_engines', label: 'Beta Engines' },
  { id: 'titled_masters', label: 'Titled Masters' },
  { id: 'club_players', label: 'Club Players' },
  { id: 'beginners_unrated', label: 'Beginners & Unrated' },
];

const CHANNELS: Array<{
  id: GlobalChatChannel;
  name: string;
  label: string;
  icon: string;
  description: string;
  isGmRestricted?: boolean;
}> = [
  {
    id: 'global',
    name: 'global',
    label: '#global · Arena Chat',
    icon: '💬',
    description: 'Open community chess discussion, matchmaking banter, and live game commentary.',
  },
  {
    id: 'gm_only',
    name: 'gm_only',
    label: '#gm_only · GM Lounge',
    icon: '👑',
    description: 'Exclusive channel for verified Grandmasters (Rating ≥ 2600). Spectating open to all players.',
    isGmRestricted: true,
  },
  {
    id: 'tactics',
    name: 'tactics',
    label: '#tactics · Tactical Studies',
    icon: '🎯',
    description: 'Puzzle motifs, opening novelties, sacrifices, and endgame masterclasses.',
  },
];

const PROMPT_SUGGESTIONS: Record<GlobalChatChannel, string[]> = {
  global: [
    'Anyone up for a 3|2 blitz sparring match?',
    'Practicing the Queen’s Gambit Orthodox lines today!',
    'Watching the live GM broadcasts—sharp positions!',
  ],
  gm_only: [
    'Center dominance via 1. e4 yields decisive positional advantages.',
    'Endgame technique: activate the king and create outside passed pawns.',
  ],
  tactics: [
    'Key motif: always identify the pinned defender before striking!',
    'Decoy sacrifice on f7 frequently wins the queen.',
    'Rooks placed on open d/e files dominate the middlegame.',
  ],
};

export const SocialView: React.FC<SocialViewProps> = ({
  onChallengeOpponent,
  userRating = 1842,
  userName = 'Elena Vance',
  onNavigatePlayGm,
}) => {
  const [activeTab, setActiveTab] = useState<'chat' | 'directory'>('chat');
  const [selectedChannel, setSelectedChannel] = useState<GlobalChatChannel>('global');
  const [filterEnabled, setFilterEnabled] = useState(true);
  const [chatInput, setChatInput] = useState('');
  const [chatHistory, setChatHistory] = useState<Record<GlobalChatChannel, GlobalChatMessage[]>>({
    global: [],
    gm_only: [],
    tactics: [],
  });
  const [wsConnected, setWsConnected] = useState(false);
  const [errorMessage, setErrorMessage] = useState<string | null>(null);
  const [category, setCategory] = useState<'all' | OpponentCategory>('all');
  const [search, setSearch] = useState('');

  const messagesEndRef = useRef<HTMLDivElement>(null);
  const wsRef = useRef<WebSocket | null>(null);

  // User is eligible to post in #gm_only if rating >= 2600 or GM title
  const isGmEligible = userRating >= 2600 || userName.toUpperCase().startsWith('GM');

  // Auto-scroll chat to latest message
  const scrollToBottom = () => {
    messagesEndRef.current?.scrollIntoView({ behavior: 'smooth' });
  };

  useEffect(() => {
    scrollToBottom();
  }, [chatHistory, selectedChannel]);

  // Initial load via REST API fallback
  useEffect(() => {
    let isCancelled = false;
    const fetchChatHistory = async () => {
      try {
        const res = await fetch('/api/social/chat');
        if (!res.ok) return;
        const data = (await res.json()) as { history?: Record<GlobalChatChannel, GlobalChatMessage[]> };
        if (!isCancelled && data.history) {
          setChatHistory(data.history);
        }
      } catch {
        // WebSocket sync will populate history
      }
    };
    void fetchChatHistory();
    return () => {
      isCancelled = true;
    };
  }, []);

  // Real-time WebSocket connection to /ws
  useEffect(() => {
    let reconnectTimer: ReturnType<typeof setTimeout> | null = null;
    let isDestroyed = false;

    const connectWebSocket = () => {
      if (isDestroyed) return;
      try {
        const protocol = window.location.protocol === 'https:' ? 'wss:' : 'ws:';
        const wsUrl = `${protocol}//${window.location.host}/ws`;
        const ws = new WebSocket(wsUrl);
        wsRef.current = ws;

        ws.onopen = () => {
          if (isDestroyed) {
            ws.close();
            return;
          }
          setWsConnected(true);
          // Register player profile
          ws.send(
            JSON.stringify({
              type: 'profile:update',
              payload: { name: userName, rating: userRating },
            })
          );
          // Request global chat history
          ws.send(JSON.stringify({ type: 'global_chat:history' }));
        };

        ws.onmessage = (event) => {
          try {
            const data = JSON.parse(event.data as string) as {
              type?: string;
              payload?: unknown;
            };
            if (data.type === 'global_chat:history') {
              const hist = data.payload as Record<GlobalChatChannel, GlobalChatMessage[]>;
              if (hist) {
                setChatHistory({
                  global: hist.global || [],
                  gm_only: hist.gm_only || [],
                  tactics: hist.tactics || [],
                });
              }
            } else if (data.type === 'global_chat:message') {
              const msg = data.payload as GlobalChatMessage;
              if (msg && msg.channel) {
                setChatHistory((prev) => {
                  const channelList = prev[msg.channel] || [];
                  if (channelList.some((m) => m.id === msg.id)) return prev;
                  return {
                    ...prev,
                    [msg.channel]: [...channelList, msg],
                  };
                });
              }
            } else if (data.type === 'global_chat:error') {
              const err = data.payload as { error?: string };
              if (err.error) {
                setErrorMessage(err.error);
                setTimeout(() => setErrorMessage(null), 6000);
              }
            }
          } catch {
            // Ignore malformed message
          }
        };

        ws.onclose = () => {
          setWsConnected(false);
          wsRef.current = null;
          if (!isDestroyed) {
            reconnectTimer = setTimeout(connectWebSocket, 3000);
          }
        };

        ws.onerror = () => {
          ws.close();
        };
      } catch {
        if (!isDestroyed) {
          reconnectTimer = setTimeout(connectWebSocket, 4000);
        }
      }
    };

    connectWebSocket();

    return () => {
      isDestroyed = true;
      if (reconnectTimer) clearTimeout(reconnectTimer);
      if (wsRef.current) {
        wsRef.current.close();
        wsRef.current = null;
      }
    };
  }, [userName, userRating]);

  // Handle posting a message
  const handleSendMessage = async (textToSend?: string) => {
    const raw = (textToSend ?? chatInput).trim();
    if (!raw) return;

    if (selectedChannel === 'gm_only' && !isGmEligible) {
      setErrorMessage(
        'The GM-Only Lounge is reserved for verified Grandmasters (Rating ≥ 2600 or GM title). Spectating is open to all!'
      );
      setTimeout(() => setErrorMessage(null), 6000);
      return;
    }

    const payload = {
      channel: selectedChannel,
      text: raw,
    };

    // Try sending over WebSocket first
    if (wsRef.current && wsRef.current.readyState === WebSocket.OPEN) {
      wsRef.current.send(
        JSON.stringify({
          type: 'global_chat:send',
          payload,
        })
      );
      setChatInput('');
    } else {
      // Fallback to REST endpoint
      try {
        const res = await fetch('/api/social/chat', {
          method: 'POST',
          headers: { 'Content-Type': 'application/json' },
          body: JSON.stringify({
            ...payload,
            senderName: userName,
            rating: userRating,
          }),
        });
        const result = (await res.json()) as { ok?: boolean; message?: GlobalChatMessage; error?: string };
        if (result.ok && result.message) {
          const msg = result.message;
          setChatHistory((prev) => ({
            ...prev,
            [msg.channel]: [...(prev[msg.channel] || []), msg],
          }));
          setChatInput('');
        } else if (result.error) {
          setErrorMessage(result.error);
          setTimeout(() => setErrorMessage(null), 6000);
        }
      } catch {
        setErrorMessage('Failed to send message. Please check connection.');
        setTimeout(() => setErrorMessage(null), 5000);
      }
    }
  };

  // Filtered opponents for directory tab
  const filteredOpponents = useMemo(() => {
    const q = search.trim().toLowerCase();
    return OPPONENTS.filter((opp) => {
      if (category !== 'all' && opp.category !== category) return false;
      if (!q) return true;
      return (
        opp.name.toLowerCase().includes(q) ||
        opp.style.toLowerCase().includes(q) ||
        opp.badgeLabel.toLowerCase().includes(q) ||
        String(opp.rating).includes(q)
      );
    });
  }, [category, search]);

  const currentChannelMessages = chatHistory[selectedChannel] || [];
  const currentChannelMeta = CHANNELS.find((c) => c.id === selectedChannel)!;
  const hasOffensiveInput = containsOffensiveLanguage(chatInput);

  return (
    <div className="w-full max-w-[1080px] flex flex-col gap-gutter-lg">
      {/* Top Header & View Tabs */}
      <header className="flex flex-col sm:flex-row sm:items-center justify-between gap-gutter-md border-b border-light-outline-variant dark:border-dark-outline-variant pb-gutter-md">
        <div>
          <h1 className="font-headline text-headline-md text-light-on-surface dark:text-dark-on-surface flex items-center gap-2">
            <span>Social &amp; Arena Community</span>
            <span className="font-all3gna text-label-md px-2 py-0.5 rounded bg-light-primary/10 dark:bg-dark-primary/10 text-light-primary dark:text-dark-primary font-bold">
              chessall3gna
            </span>
          </h1>
          <p className="font-body text-body-md text-light-on-surface-variant dark:text-dark-on-surface-variant">
            Connect with club members, chat in live global channels, and challenge 40+ rated players and engines
          </p>
        </div>

        {/* Tab Switcher: Chat vs Directory */}
        <div className="inline-flex rounded-md p-1 bg-light-surface-container-low dark:bg-dark-surface-container border border-light-outline-variant dark:border-dark-outline-variant shrink-0 self-start sm:self-auto">
          <button
            type="button"
            onClick={() => setActiveTab('chat')}
            className={`px-3 py-1.5 rounded text-label-md font-body font-medium transition-colors flex items-center gap-1.5 ${
              activeTab === 'chat'
                ? 'bg-light-primary text-light-on-primary shadow-sm'
                : 'text-light-on-surface-variant dark:text-dark-on-surface-variant hover:text-light-on-surface'
            }`}
          >
            <span>💬</span>
            <span>Global Chat &amp; GM Lounge</span>
          </button>
          <button
            type="button"
            onClick={() => setActiveTab('directory')}
            className={`px-3 py-1.5 rounded text-label-md font-body font-medium transition-colors flex items-center gap-1.5 ${
              activeTab === 'directory'
                ? 'bg-light-primary text-light-on-primary shadow-sm'
                : 'text-light-on-surface-variant dark:text-dark-on-surface-variant hover:text-light-on-surface'
            }`}
          >
            <span>♟️</span>
            <span>Players &amp; Engines</span>
          </button>
        </div>
      </header>

      {/* Error alert toast */}
      {errorMessage && (
        <div
          role="alert"
          className="rounded-md p-gutter-sm bg-error/10 border border-error/30 text-error font-body text-body-md flex items-center justify-between"
        >
          <div className="flex items-center gap-2">
            <span className="text-lg">⚠️</span>
            <span>{errorMessage}</span>
          </div>
          <button
            type="button"
            onClick={() => setErrorMessage(null)}
            className="text-label-sm font-mono px-2 py-1 rounded hover:bg-error/20"
          >
            Dismiss
          </button>
        </div>
      )}

      {/* TAB 1: GLOBAL CHAT ROOM & GM LOUNGE */}
      {activeTab === 'chat' && (
        <section aria-label="Global Chat Arena" className="flex flex-col gap-gutter-md">
          {/* Channel Selector Bar + Moderation Filter Toggle + WS Status */}
          <div className="flex flex-wrap items-center justify-between gap-gutter-sm bg-light-surface-container-lowest dark:bg-dark-surface-container-low border border-light-outline-variant dark:border-dark-outline-variant p-gutter-sm rounded-lg">
            {/* Channel Tabs */}
            <div className="flex flex-wrap items-center gap-1.5">
              {CHANNELS.map((ch) => {
                const isSelected = selectedChannel === ch.id;
                const msgCount = (chatHistory[ch.id] || []).length;
                return (
                  <button
                    key={ch.id}
                    type="button"
                    onClick={() => setSelectedChannel(ch.id)}
                    className={`px-3 py-1.5 rounded-md font-body text-label-md font-semibold transition-all flex items-center gap-2 ${
                      isSelected
                        ? 'bg-light-primary text-light-on-primary shadow-sm'
                        : 'bg-light-surface-container-low dark:bg-dark-surface-container text-light-on-surface-variant dark:text-dark-on-surface-variant hover:text-light-on-surface hover:bg-light-surface-container'
                    }`}
                  >
                    <span>{ch.icon}</span>
                    <span>{ch.label}</span>
                    <span
                      className={`text-[10px] px-1.5 py-0.2 rounded-full font-mono ${
                        isSelected
                          ? 'bg-light-on-primary/20 text-light-on-primary'
                          : 'bg-light-surface-variant dark:bg-dark-surface-variant text-light-on-surface-variant'
                      }`}
                    >
                      {msgCount}
                    </span>
                    {ch.isGmRestricted && (
                      <span
                        title="GM Restricted Channel (Rating 2600+ to post)"
                        className={`text-[10px] font-mono px-1 rounded uppercase tracking-wider ${
                          isSelected ? 'bg-amber-400 text-slate-900 font-bold' : 'text-amber-500'
                        }`}
                      >
                        GM
                      </span>
                    )}
                  </button>
                );
              })}
            </div>

            {/* Filter Toggle & Live WS Indicator */}
            <div className="flex items-center gap-3 ml-auto">
              {/* Offensive Language Filter Toggle */}
              <label
                className="flex items-center gap-2 text-label-sm font-body text-light-on-surface-variant dark:text-dark-on-surface-variant cursor-pointer select-none"
                title="When ON, curse words and slurs are automatically masked with asterisks according to FIDE fair play rules"
              >
                <input
                  type="checkbox"
                  checked={filterEnabled}
                  onChange={(e) => setFilterEnabled(e.target.checked)}
                  className="rounded border-light-outline-variant text-light-primary focus:ring-light-primary h-4 w-4"
                />
                <span className="flex items-center gap-1 font-medium">
                  <span className="text-xs">🛡️</span>
                  <span>Offensive Filter:</span>
                  <span className={filterEnabled ? 'text-success font-bold' : 'text-amber-600 font-bold'}>
                    {filterEnabled ? 'ON' : 'OFF'}
                  </span>
                </span>
              </label>

              {/* Real-time WebSocket connection badge */}
              <span
                className={`inline-flex items-center gap-1 text-[11px] font-mono px-2 py-0.5 rounded-full border ${
                  wsConnected
                    ? 'bg-emerald-50 text-emerald-700 border-emerald-200 dark:bg-emerald-950/40 dark:text-emerald-400 dark:border-emerald-800'
                    : 'bg-amber-50 text-amber-700 border-amber-200 dark:bg-amber-950/40 dark:text-amber-400 dark:border-amber-800'
                }`}
                title={wsConnected ? 'Real-Time WebSocket Sync Active' : 'Connecting WebSocket...'}
              >
                <span
                  className={`w-1.5 h-1.5 rounded-full ${wsConnected ? 'bg-emerald-500 animate-pulse' : 'bg-amber-500'}`}
                />
                <span>{wsConnected ? 'Live Sync' : 'Reconnecting'}</span>
              </span>
            </div>
          </div>

          {/* Active Channel Info Strip */}
          <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-gutter-sm bg-light-surface-container-low dark:bg-dark-surface-container-lowest p-gutter-sm rounded-lg border border-light-outline-variant/60 dark:border-dark-outline-variant/60 text-label-sm">
            <div className="flex items-center gap-2 text-light-on-surface dark:text-dark-on-surface">
              <span className="font-semibold text-light-primary dark:text-dark-primary">
                {currentChannelMeta.label}:
              </span>
              <span className="text-light-on-surface-variant dark:text-dark-on-surface-variant">
                {currentChannelMeta.description}
              </span>
            </div>

            {selectedChannel === 'gm_only' && (
              <div className="flex items-center gap-2 shrink-0">
                <span className="text-xs font-mono text-amber-600 dark:text-amber-400 font-medium">
                  Active GMs: Jesus, Magnus, All 3gna, Nisan, Esref
                </span>
                {onNavigatePlayGm && (
                  <button
                    type="button"
                    onClick={onNavigatePlayGm}
                    className="px-2 py-1 rounded bg-amber-500/20 text-amber-700 dark:text-amber-300 border border-amber-500/30 text-[11px] font-medium hover:bg-amber-500/30 transition-colors"
                  >
                    Challenge GMs in Arena →
                  </button>
                )}
              </div>
            )}
          </div>

          {/* Message Stream Container */}
          <div className="h-[460px] overflow-y-auto rounded-lg bg-light-surface-container-lowest dark:bg-dark-surface-container-low border border-light-outline-variant dark:border-dark-outline-variant p-gutter-md flex flex-col gap-gutter-sm shadow-inner">
            {currentChannelMessages.length === 0 ? (
              <div className="m-auto text-center py-12 text-light-on-surface-variant dark:text-dark-on-surface-variant font-body">
                <p className="text-3xl mb-2">{currentChannelMeta.icon}</p>
                <p className="font-headline text-title-md text-light-on-surface dark:text-dark-on-surface">
                  No messages yet in {currentChannelMeta.label}
                </p>
                <p className="text-body-sm mt-1">Be the first player to start the conversation!</p>
              </div>
            ) : (
              currentChannelMessages.map((msg) => {
                const isAll3gna = isAll3gnaBot(msg.senderName);
                const isCurrentUser = msg.senderName === userName;
                const displayText = filterEnabled ? msg.filteredText : msg.text;

                return (
                  <article
                    key={msg.id}
                    className={`rounded-md p-gutter-sm flex items-start gap-gutter-sm transition-colors border ${
                      isCurrentUser
                        ? 'bg-light-primary/5 dark:bg-dark-primary/5 border-light-primary/20 dark:border-dark-primary/20'
                        : msg.isGm
                        ? 'bg-amber-50/50 dark:bg-amber-950/20 border-amber-300/40 dark:border-amber-700/40'
                        : 'bg-light-surface-container-low/50 dark:bg-dark-surface-container/50 border-light-outline-variant/40 dark:border-dark-outline-variant/40'
                    }`}
                  >
                    {/* Sender Avatar with piece emblem */}
                    <PlayerAvatar
                      name={msg.senderName}
                      pieceLogo={msg.pieceLogo}
                      sizeClass="w-9 h-9"
                      showOnline={false}
                    />

                    <div className="flex-1 min-w-0">
                      {/* Message Header: Name, Title, Rating, Timestamp */}
                      <div className="flex flex-wrap items-center gap-1.5 leading-none mb-1">
                        {msg.title && (
                          <span
                            className={`font-mono text-[10px] px-1.5 py-0.5 rounded font-bold uppercase ${
                              msg.title === 'GM'
                                ? 'bg-amber-100 dark:bg-amber-900/60 text-amber-800 dark:text-amber-200 border border-amber-400/40'
                                : 'bg-light-secondary-container text-light-on-secondary-container'
                            }`}
                          >
                            {msg.title}
                          </span>
                        )}

                        <span
                          className={`font-semibold text-body-md ${
                            isAll3gna
                              ? 'font-all3gna text-light-primary dark:text-dark-primary text-base font-bold'
                              : 'font-headline text-light-on-surface dark:text-dark-on-surface'
                          }`}
                        >
                          {msg.senderName}
                        </span>

                        <span className="font-mono text-[11px] text-light-on-surface-variant dark:text-dark-on-surface-variant">
                          ({msg.rating})
                        </span>

                        {msg.isGm && (
                          <span
                            title="Verified Grandmaster"
                            className="text-xs text-amber-500"
                            aria-label="Verified Grandmaster"
                          >
                            👑
                          </span>
                        )}

                        <span className="ml-auto font-mono text-[10px] text-light-on-surface-variant/70 dark:text-dark-on-surface-variant/70">
                          {msg.timestamp}
                        </span>
                      </div>

                      {/* Message Body */}
                      <p className="font-body text-body-md text-light-on-surface dark:text-dark-on-surface break-words leading-relaxed">
                        {displayText}
                      </p>

                      {/* Filter Notice Tag if text had offensive language */}
                      {msg.wasFiltered && (
                        <div className="mt-1 flex items-center gap-1 text-[10px] font-mono text-light-on-surface-variant dark:text-dark-on-surface-variant">
                          <span className="text-xs">🛡️</span>
                          <span className="italic">
                            {filterEnabled
                              ? 'Moderated by Fair-Play offensive filter'
                              : 'Original text contains flagged language'}
                          </span>
                        </div>
                      )}
                    </div>
                  </article>
                );
              })
            )}
            <div ref={messagesEndRef} />
          </div>

          {/* Prompt Suggestion Chips */}
          <div className="flex flex-wrap items-center gap-1.5 text-xs">
            <span className="text-light-on-surface-variant dark:text-dark-on-surface-variant font-mono text-[11px]">
              Suggestions:
            </span>
            {PROMPT_SUGGESTIONS[selectedChannel].map((prompt, idx) => (
              <button
                key={idx}
                type="button"
                onClick={() => setChatInput(prompt)}
                className="px-2.5 py-1 rounded-full bg-light-surface-container dark:bg-dark-surface-container border border-light-outline-variant dark:border-dark-outline-variant text-light-on-surface-variant dark:text-dark-on-surface-variant hover:text-light-on-surface hover:border-light-primary transition-colors text-[11px]"
              >
                &ldquo;{prompt}&rdquo;
              </button>
            ))}
          </div>

          {/* Channel Composer / GM Access Gate */}
          {selectedChannel === 'gm_only' && !isGmEligible ? (
            /* Locked GM Lounge Notice for Non-GM Players */
            <div className="rounded-lg p-gutter-md bg-amber-50/80 dark:bg-amber-950/40 border border-amber-300 dark:border-amber-700 flex flex-col sm:flex-row sm:items-center justify-between gap-gutter-md">
              <div className="flex items-start gap-3">
                <span className="text-2xl">🔒</span>
                <div>
                  <h2 className="font-headline text-title-sm text-amber-900 dark:text-amber-200 font-bold">
                    Grandmaster-Only Channel · Spectating Active
                  </h2>
                  <p className="font-body text-body-sm text-amber-800 dark:text-amber-300">
                    Posting in <code className="font-mono font-bold">#gm_only</code> is reserved for verified
                    Grandmasters (Rating ≥ 2600 or GM title). Your current rating is{' '}
                    <span className="font-mono font-bold">{userRating}</span>. You can spectate all GM discussions
                    live, or challenge them in the GM Arena!
                  </p>
                </div>
              </div>

              {onNavigatePlayGm && (
                <button
                  type="button"
                  onClick={onNavigatePlayGm}
                  className="px-gutter-md py-2 rounded bg-amber-600 text-white font-body text-label-md font-semibold hover:bg-amber-700 transition-colors whitespace-nowrap shrink-0 shadow-sm"
                >
                  Challenge Grandmasters →
                </button>
              )}
            </div>
          ) : (
            /* Active Composer Input */
            <form
              onSubmit={(e) => {
                e.preventDefault();
                void handleSendMessage();
              }}
              className="flex flex-col gap-1.5"
            >
              <div className="flex items-center gap-gutter-sm">
                <div className="relative flex-1">
                  <input
                    type="text"
                    value={chatInput}
                    onChange={(e) => setChatInput(e.target.value)}
                    placeholder={`Message #${selectedChannel} as ${userName} (${userRating})...`}
                    maxLength={400}
                    className="w-full rounded-md border border-light-outline-variant dark:border-dark-outline-variant bg-light-surface-container-lowest dark:bg-dark-surface-container px-gutter-sm py-2.5 font-body text-body-md text-light-on-surface dark:text-dark-on-surface focus:border-light-primary focus:outline-none placeholder:text-light-on-surface-variant/60"
                  />
                  <div className="absolute right-2.5 top-1/2 -translate-y-1/2 font-mono text-[10px] text-light-on-surface-variant/50">
                    {chatInput.length}/400
                  </div>
                </div>

                <button
                  type="submit"
                  disabled={!chatInput.trim()}
                  className="px-gutter-md py-2.5 rounded-md bg-light-primary text-light-on-primary font-body text-label-md font-semibold hover:bg-light-primary-container disabled:opacity-40 disabled:cursor-not-allowed transition-all whitespace-nowrap flex items-center gap-1.5 shadow-sm"
                >
                  <span>Send</span>
                  <span>➤</span>
                </button>
              </div>

              {/* Pre-send offensive language warning */}
              {hasOffensiveInput && (
                <div className="flex items-center gap-1.5 text-xs text-amber-600 dark:text-amber-400 font-mono">
                  <span>🛡️</span>
                  <span>
                    Notice: Language filter will mask flagged words before displaying in the arena chat.
                  </span>
                </div>
              )}
            </form>
          )}
        </section>
      )}

      {/* TAB 2: PLAYERS & CHESS ENGINES DIRECTORY */}
      {activeTab === 'directory' && (
        <section aria-label="Players and Engines Directory" className="flex flex-col gap-gutter-md">
          <div className="flex flex-col sm:flex-row items-stretch sm:items-center justify-between gap-gutter-md">
            <div className="flex flex-wrap gap-gutter-xs">
              {CATEGORY_TABS.map((tab) => (
                <button
                  key={tab.id}
                  type="button"
                  onClick={() => setCategory(tab.id)}
                  className={`px-gutter-md py-gutter-xs rounded border font-body text-label-md transition-colors whitespace-nowrap ${
                    category === tab.id
                      ? 'bg-light-primary text-light-on-primary border-light-primary'
                      : 'bg-light-surface-container-lowest dark:bg-dark-surface-container-low border-light-outline-variant dark:border-dark-outline-variant text-light-on-surface-variant dark:text-dark-on-surface-variant hover:text-light-on-surface'
                  }`}
                >
                  {tab.label}
                </button>
              ))}
            </div>

            <input
              type="search"
              value={search}
              onChange={(e) => setSearch(e.target.value)}
              placeholder="Search player, engine, or rating..."
              aria-label="Search opponents"
              className="w-full sm:w-64 rounded border border-light-outline-variant dark:border-dark-outline-variant bg-light-surface-container-lowest dark:bg-dark-surface-container px-gutter-sm py-gutter-xs font-body text-body-md text-light-on-surface dark:text-dark-on-surface focus:border-light-primary focus:outline-none"
            />
          </div>

          <div className="grid grid-cols-1 md:grid-cols-2 gap-gutter-md">
            {filteredOpponents.map((opp) => (
              <article
                key={opp.id}
                className="rounded-md bg-light-surface-container-lowest dark:bg-dark-surface-container-low border border-light-outline-variant dark:border-dark-outline-variant p-gutter-md flex flex-col justify-between gap-gutter-md"
              >
                <div className="flex items-start justify-between gap-gutter-sm">
                  <div className="flex items-center gap-gutter-sm min-w-0">
                    <PlayerAvatar
                      src={opp.avatar}
                      name={opp.name}
                      pieceLogo={opp.pieceLogo}
                      sizeClass="w-11 h-11"
                    />
                    <div className="min-w-0">
                      <div className="flex items-center gap-1.5">
                        {opp.title && (
                          <span className="font-mono text-label-sm font-bold text-light-secondary dark:text-dark-secondary">
                            {opp.title}
                          </span>
                        )}
                        <h2
                          className={`${
                            isAll3gnaBot(opp.id)
                              ? 'font-all3gna text-title-md text-light-primary dark:text-dark-primary'
                              : 'font-headline text-title-md text-light-on-surface dark:text-dark-on-surface'
                          } truncate`}
                        >
                          {opp.name}
                        </h2>
                        <span className="font-mono text-label-sm text-light-on-surface-variant dark:text-dark-on-surface-variant">
                          {opp.country}
                        </span>
                      </div>
                      <p className="font-body text-label-sm text-light-on-surface-variant dark:text-dark-on-surface-variant">
                        {opp.style}
                      </p>
                    </div>
                  </div>

                  <div className="text-right shrink-0">
                    <p className="font-mono text-title-md font-bold text-light-on-surface dark:text-dark-on-surface tabular-nums">
                      {opp.isUnratedDefault ? 'Unrated' : opp.rating}
                    </p>
                    <p className="font-mono text-label-sm text-light-on-surface-variant dark:text-dark-on-surface-variant">
                      {opp.badgeLabel}
                    </p>
                  </div>
                </div>

                <div className="flex items-center justify-between gap-gutter-sm pt-gutter-sm border-t border-light-outline-variant dark:border-dark-outline-variant">
                  <span className="font-mono text-label-sm text-light-on-surface-variant dark:text-dark-on-surface-variant">
                    Form: {opp.recentForm}
                  </span>
                  <div className="flex items-center gap-gutter-xs">
                    <button
                      type="button"
                      onClick={() => onChallengeOpponent(opp, false)}
                      className="px-gutter-sm py-1.5 rounded border border-light-outline-variant dark:border-dark-outline-variant bg-light-surface-container-low dark:bg-dark-surface-container text-light-on-surface dark:text-dark-on-surface font-body text-label-md hover:bg-light-surface-container transition-colors whitespace-nowrap"
                    >
                      Play Unrated
                    </button>
                    {!opp.isUnratedDefault && (
                      <button
                        type="button"
                        onClick={() => onChallengeOpponent(opp, true)}
                        className="px-gutter-sm py-1.5 rounded bg-light-primary text-light-on-primary font-body text-label-md hover:bg-light-primary-container transition-colors whitespace-nowrap"
                      >
                        Play Rated
                      </button>
                    )}
                  </div>
                </div>
              </article>
            ))}
          </div>
        </section>
      )}
    </div>
  );
};
