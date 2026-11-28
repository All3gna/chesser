import React, { useEffect, useMemo, useState } from 'react';
import { Chess } from 'chess.js';
import {
  ChessComStreamer,
  FALLBACK_CHESSCOM_GAMES,
  FALLBACK_CHESSCOM_STREAMERS,
  FALLBACK_LICHESS_GAMES,
  FALLBACK_TOURNAMENTS,
  fetchChessComLiveStreams,
  fetchLichessLiveTournaments,
  fetchLichessTournamentGames,
  fetchLichessTvGames,
  LichessTournamentItem,
  WatchableGame,
} from '../data/lichessLiveApi';
import { MASTER_BROADCASTS } from '../data/matchData';
import { Chessboard } from './Chessboard';
import { AppSettings } from './SettingsModal';

interface WatchViewProps {
  settings: AppSettings;
  onAnalyzeGame?: (moves: string[], label: string) => void;
}

const CLASSIC_WATCH_GAMES: WatchableGame[] = MASTER_BROADCASTS.map((b) => ({
  id: b.id,
  event: b.event,
  round: b.round,
  white: { ...b.white, title: 'GM' },
  black: { ...b.black, title: 'GM' },
  opening: b.opening,
  result: b.result,
  moves: b.moves,
  source: 'Master Classic',
  speed: 'Classical',
}));

function isSafeHttps(url?: string): url is string {
  if (!url) return false;
  try {
    return new URL(url).protocol === 'https:';
  } catch {
    return false;
  }
}

export const WatchView: React.FC<WatchViewProps> = ({ settings, onAnalyzeGame }) => {
  const [feedTab, setFeedTab] = useState<'lichess_tv' | 'chesscom' | 'tournaments' | 'classics'>(
    'lichess_tv'
  );
  const [tvGames, setTvGames] = useState<WatchableGame[]>(
    FALLBACK_LICHESS_GAMES.filter((g) => g.source === 'Lichess TV')
  );
  const [chessComStreamers, setChessComStreamers] = useState<ChessComStreamer[]>(
    FALLBACK_CHESSCOM_STREAMERS
  );
  const [chessComGames, setChessComGames] = useState<WatchableGame[]>(FALLBACK_CHESSCOM_GAMES);
  const [tournaments, setTournaments] = useState<LichessTournamentItem[]>(FALLBACK_TOURNAMENTS);
  const [selectedTournamentId, setSelectedTournamentId] = useState<string>(
    FALLBACK_TOURNAMENTS[0]?.id ?? ''
  );
  const [tournamentGames, setTournamentGames] = useState<WatchableGame[]>(
    FALLBACK_LICHESS_GAMES.slice(0, 2)
  );
  const [loadingFeed, setLoadingFeed] = useState<boolean>(false);
  const [liveStatusNote, setLiveStatusNote] = useState<string>(
    'Connecting to Lichess & Chess.com live streams...'
  );

  // Real-time SSE board state from Lichess TV live stream
  const [liveStreamFen, setLiveStreamFen] = useState<string | null>(null);
  const [liveStreamLastMove, setLiveStreamLastMove] = useState<{ from: string; to: string } | null>(
    null
  );
  const [liveStreamPlayers, setLiveStreamPlayers] = useState<{
    white: string;
    black: string;
  } | null>(null);
  const [followLiveSse, setFollowLiveSse] = useState<boolean>(true);

  const [selectedGameId, setSelectedGameId] = useState<string>(FALLBACK_LICHESS_GAMES[0].id);
  const [plyIdx, setPlyIdx] = useState(12);
  const [autoPlaying, setAutoPlaying] = useState(false);

  const loadAllLiveFeeds = async () => {
    setLoadingFeed(true);
    const [tvRes, chessComRes, tournRes] = await Promise.all([
      fetchLichessTvGames(),
      fetchChessComLiveStreams(),
      fetchLichessLiveTournaments(),
    ]);
    setTvGames(tvRes.games);
    setChessComStreamers(chessComRes.streamers);
    setChessComGames(chessComRes.games);
    setTournaments(tournRes.tournaments);

    if (tvRes.fromLiveApi || chessComRes.fromLiveApi || tournRes.fromLiveApi) {
      setLiveStatusNote('Live streams synced with Lichess TV & Chess.com');
    } else {
      setLiveStatusNote('Showing cached Lichess & Chess.com streams (offline fallback)');
    }

    if (tournRes.tournaments[0]) {
      setSelectedTournamentId(tournRes.tournaments[0].id);
      const tGamesRes = await fetchLichessTournamentGames(
        tournRes.tournaments[0].id,
        tournRes.tournaments[0].name
      );
      setTournamentGames(tGamesRes.games);
    }
    setLoadingFeed(false);
  };

  useEffect(() => {
    void loadAllLiveFeeds();
  }, []);

  // Connect to Server-Sent Events Lichess TV real-time stream when watching Lichess TV
  useEffect(() => {
    if (feedTab !== 'lichess_tv' || !followLiveSse || typeof EventSource === 'undefined') {
      return;
    }

    const es = new EventSource('/api/streams/lichess/live');
    es.addEventListener('lichess_feed', (event) => {
      try {
        const frame = JSON.parse((event as MessageEvent).data) as {
          t?: string;
          d?: {
            fen?: string;
            lm?: string;
            players?: Array<{ user?: { name?: string }; rating?: number; color?: string }>;
          };
        };
        if (frame.d?.fen) {
          setLiveStreamFen(frame.d.fen);
        }
        if (frame.d?.lm && frame.d.lm.length >= 4) {
          setLiveStreamLastMove({ from: frame.d.lm.slice(0, 2), to: frame.d.lm.slice(2, 4) });
        }
        if (frame.d?.players && frame.d.players.length >= 2) {
          const w = frame.d.players.find((p) => p.color === 'white') ?? frame.d.players[0];
          const b = frame.d.players.find((p) => p.color === 'black') ?? frame.d.players[1];
          setLiveStreamPlayers({
            white: `${w.user?.name ?? 'White'} (${w.rating ?? '—'})`,
            black: `${b.user?.name ?? 'Black'} (${b.rating ?? '—'})`,
          });
        }
      } catch {
        // ignore non-board frame
      }
    });

    return () => {
      es.close();
    };
  }, [feedTab, followLiveSse]);

  const handleSelectTournament = async (t: LichessTournamentItem) => {
    setSelectedTournamentId(t.id);
    setLoadingFeed(true);
    const res = await fetchLichessTournamentGames(t.id, t.name);
    setTournamentGames(res.games);
    if (res.games[0]) {
      setAutoPlaying(false);
      setSelectedGameId(res.games[0].id);
      setPlyIdx(Math.min(10, res.games[0].moves.length));
    }
    setLoadingFeed(false);
  };

  const activeList: WatchableGame[] =
    feedTab === 'lichess_tv'
      ? tvGames
      : feedTab === 'chesscom'
      ? chessComGames
      : feedTab === 'tournaments'
      ? tournamentGames
      : CLASSIC_WATCH_GAMES;

  const game =
    activeList.find((g) => g.id === selectedGameId) ??
    activeList[0] ??
    CLASSIC_WATCH_GAMES[0];

  useEffect(() => {
    if (!autoPlaying) return;
    const timer = window.setInterval(() => {
      setPlyIdx((p) => {
        if (p >= game.moves.length) {
          setAutoPlaying(false);
          return p;
        }
        return p + 1;
      });
    }, 850);
    return () => window.clearInterval(timer);
  }, [autoPlaying, game.moves.length]);

  const { fen, lastMove } = useMemo(() => {
    const chess = new Chess();
    let lm: { from: string; to: string } | null = null;
    for (let i = 0; i < Math.min(plyIdx, game.moves.length); i++) {
      try {
        const res = chess.move(game.moves[i]);
        if (res) lm = { from: res.from, to: res.to };
      } catch {
        break;
      }
    }
    return { fen: chess.fen(), lastMove: lm };
  }, [game, plyIdx]);

  const showingLiveSseBoard = feedTab === 'lichess_tv' && followLiveSse && Boolean(liveStreamFen);
  const displayedFen = showingLiveSseBoard && liveStreamFen ? liveStreamFen : fen;
  const displayedLastMove = showingLiveSseBoard ? liveStreamLastMove : lastMove;

  return (
    <div className="w-full max-w-[1060px] grid grid-cols-1 lg:grid-cols-[minmax(0,1fr)_390px] gap-gutter-lg items-start">
      <section className="flex flex-col gap-gutter-sm w-full max-w-[580px] mx-auto">
        <div className="flex items-center justify-between px-gutter-md py-gutter-sm rounded-md bg-light-surface-container-lowest dark:bg-dark-surface-container-low border border-light-outline-variant dark:border-dark-outline-variant">
          <span className="font-headline text-title-md text-light-on-surface dark:text-dark-on-surface truncate">
            ●{' '}
            {showingLiveSseBoard && liveStreamPlayers
              ? liveStreamPlayers.black
              : `${game.black.title ? `${game.black.title} ` : ''}${game.black.name} (${game.black.rating})`}
          </span>
          <span className="font-mono text-label-sm text-light-on-surface-variant dark:text-dark-on-surface-variant shrink-0">
            {showingLiveSseBoard ? 'LIVE TV STREAM' : game.speed ?? game.black.country}
          </span>
        </div>

        <Chessboard
          fen={displayedFen}
          interactive={false}
          lastMove={displayedLastMove}
          showCoordinates={settings.showCoordinates}
          showLegalMoves={false}
          onMove={() => false}
        />

        <div className="flex items-center justify-between px-gutter-md py-gutter-sm rounded-md bg-light-surface-container-lowest dark:bg-dark-surface-container-low border border-light-outline-variant dark:border-dark-outline-variant">
          <span className="font-headline text-title-md text-light-on-surface dark:text-dark-on-surface truncate">
            ○{' '}
            {showingLiveSseBoard && liveStreamPlayers
              ? liveStreamPlayers.white
              : `${game.white.title ? `${game.white.title} ` : ''}${game.white.name} (${game.white.rating})`}
          </span>
          <span className="font-mono text-label-sm text-light-on-surface-variant dark:text-dark-on-surface-variant shrink-0 tabular-nums">
            {showingLiveSseBoard ? 'Streaming Live' : `Result ${game.result}`}
          </span>
        </div>
      </section>

      <aside className="rounded-md bg-light-surface-container-lowest dark:bg-dark-surface-container-low border border-light-outline-variant dark:border-dark-outline-variant p-gutter-md flex flex-col gap-gutter-md">
        <header className="flex items-start justify-between gap-2 border-b border-light-outline-variant dark:border-dark-outline-variant pb-gutter-sm">
          <div>
            <p className="font-body text-label-sm text-light-secondary dark:text-dark-secondary">
              Lichess &amp; Chess.com Live Streams
            </p>
            <h1 className="font-headline text-title-lg text-light-on-surface dark:text-dark-on-surface">
              Watch Live Chess
            </h1>
            <p className="font-body text-label-sm text-light-on-surface-variant dark:text-dark-on-surface-variant">
              {liveStatusNote}
            </p>
          </div>
          <button
            type="button"
            onClick={() => void loadAllLiveFeeds()}
            disabled={loadingFeed}
            aria-label="Refresh live streams"
            className="px-2.5 py-1 rounded border border-light-outline-variant dark:border-dark-outline-variant font-body text-label-sm hover:bg-light-surface-container dark:hover:bg-dark-surface-container disabled:opacity-50 shrink-0"
          >
            {loadingFeed ? 'Syncing...' : 'Refresh'}
          </button>
        </header>

        {/* Source Tabs */}
        <div
          role="tablist"
          aria-label="Watch feed sources"
          className="grid grid-cols-2 sm:grid-cols-4 gap-1 p-1 rounded bg-light-surface-container dark:bg-dark-surface-container border border-light-outline-variant dark:border-dark-outline-variant"
        >
          {(
            [
              { id: 'lichess_tv', label: 'Lichess Live' },
              { id: 'chesscom', label: 'Chess.com' },
              { id: 'tournaments', label: 'Arenas' },
              { id: 'classics', label: 'Classics' },
            ] as const
          ).map((t) => (
            <button
              key={t.id}
              type="button"
              role="tab"
              aria-selected={feedTab === t.id}
              onClick={() => {
                setFeedTab(t.id);
                setAutoPlaying(false);
                if (t.id !== 'lichess_tv') {
                  setFollowLiveSse(false);
                }
                const list =
                  t.id === 'lichess_tv'
                    ? tvGames
                    : t.id === 'chesscom'
                    ? chessComGames
                    : t.id === 'tournaments'
                    ? tournamentGames
                    : CLASSIC_WATCH_GAMES;
                if (list[0]) {
                  setSelectedGameId(list[0].id);
                  setPlyIdx(Math.min(10, list[0].moves.length));
                }
              }}
              className={`py-1.5 px-1 rounded-sm font-body text-label-sm transition-colors whitespace-nowrap ${
                feedTab === t.id
                  ? 'bg-light-surface-container-lowest dark:bg-dark-surface-container-high text-light-on-surface dark:text-dark-on-surface font-semibold shadow-sm'
                  : 'text-light-on-surface-variant dark:text-dark-on-surface-variant'
              }`}
            >
              {t.label}
            </button>
          ))}
        </div>

        {/* Lichess TV Live Stream Mode Toggle */}
        {feedTab === 'lichess_tv' && (
          <div className="flex items-center justify-between gap-2 px-gutter-sm py-1.5 rounded border border-light-outline-variant dark:border-dark-outline-variant bg-light-surface-container-low dark:bg-dark-surface-container">
            <span className="font-body text-label-sm text-light-on-surface dark:text-dark-on-surface">
              {followLiveSse ? 'Real-Time TV Feed Active' : 'Browsing Featured Boards'}
            </span>
            <button
              type="button"
              onClick={() => setFollowLiveSse((v) => !v)}
              className="px-2 py-0.5 rounded bg-light-primary text-light-on-primary font-body text-label-sm whitespace-nowrap"
            >
              {followLiveSse ? 'Inspect Boards' : 'Follow Live Feed'}
            </button>
          </div>
        )}

        {/* Chess.com Live Streamers Bar */}
        {feedTab === 'chesscom' && (
          <div className="flex flex-col gap-1">
            <p className="font-body text-label-sm text-light-on-surface-variant dark:text-dark-on-surface-variant">
              Chess.com Live Streamers ({chessComStreamers.length})
            </p>
            <div className="max-h-[118px] overflow-y-auto flex flex-col gap-1 pr-1">
              {chessComStreamers.map((streamer) => (
                <div
                  key={streamer.username}
                  className="px-2.5 py-1.5 rounded border border-light-outline-variant dark:border-dark-outline-variant bg-light-surface-container-low dark:bg-dark-surface-container flex items-center justify-between gap-2"
                >
                  <div className="min-w-0">
                    <p className="font-headline text-label-md text-light-on-surface dark:text-dark-on-surface truncate">
                      {streamer.username}
                    </p>
                    <p className="font-body text-label-sm text-light-on-surface-variant dark:text-dark-on-surface-variant">
                      {streamer.platform} · Live Broadcast
                    </p>
                  </div>
                  {isSafeHttps(streamer.streamUrl) && (
                    <a
                      href={streamer.streamUrl}
                      target="_blank"
                      rel="noopener noreferrer"
                      className="px-2 py-1 rounded bg-light-primary text-light-on-primary font-body text-label-sm whitespace-nowrap hover:bg-light-primary-container"
                    >
                      Open Stream
                    </a>
                  )}
                </div>
              ))}
            </div>
          </div>
        )}

        {/* Live Lichess Tournament Picker */}
        {feedTab === 'tournaments' && (
          <div className="flex flex-col gap-1">
            <p className="font-body text-label-sm text-light-on-surface-variant dark:text-dark-on-surface-variant">
              Lichess Arenas ({tournaments.length})
            </p>
            <div className="max-h-[120px] overflow-y-auto flex flex-col gap-1 pr-1">
              {tournaments.map((t) => (
                <button
                  key={t.id}
                  type="button"
                  onClick={() => void handleSelectTournament(t)}
                  className={`px-2.5 py-1.5 rounded border text-left transition-colors ${
                    selectedTournamentId === t.id
                      ? 'bg-light-surface-variant dark:bg-dark-surface-variant border-light-primary dark:border-dark-primary'
                      : 'bg-light-surface-container-low dark:bg-dark-surface-container border-light-outline-variant dark:border-dark-outline-variant'
                  }`}
                >
                  <div className="flex items-center justify-between gap-2">
                    <span className="font-headline text-label-md text-light-on-surface dark:text-dark-on-surface truncate">
                      {t.name}
                    </span>
                    <span className="font-mono text-label-sm uppercase text-light-primary dark:text-dark-primary shrink-0">
                      {t.status === 'started' ? 'LIVE' : t.status}
                    </span>
                  </div>
                  <p className="font-mono text-label-sm text-light-on-surface-variant dark:text-dark-on-surface-variant tabular-nums">
                    {t.perfName} {t.clockLabel} · {t.nbPlayers.toLocaleString()} players
                  </p>
                </button>
              ))}
            </div>
          </div>
        )}

        {/* Games List */}
        <div className="max-h-[150px] overflow-y-auto flex flex-col gap-1 pr-1">
          {activeList.map((b) => (
            <button
              key={b.id}
              type="button"
              onClick={() => {
                setFollowLiveSse(false);
                setAutoPlaying(false);
                setSelectedGameId(b.id);
                setPlyIdx(Math.min(10, b.moves.length));
              }}
              className={`px-gutter-sm py-gutter-xs rounded border text-left transition-colors ${
                b.id === game.id && !showingLiveSseBoard
                  ? 'bg-light-surface-variant dark:bg-dark-surface-variant border-light-primary dark:border-dark-primary'
                  : 'bg-light-surface-container-low dark:bg-dark-surface-container border-light-outline-variant dark:border-dark-outline-variant'
              }`}
            >
              <div className="flex items-center justify-between gap-2">
                <p className="font-headline text-label-md text-light-on-surface dark:text-dark-on-surface truncate">
                  {b.white.name} vs {b.black.name}
                </p>
                <span className="font-mono text-label-sm tabular-nums text-light-on-surface-variant shrink-0">
                  {b.result}
                </span>
              </div>
              <p className="font-body text-label-sm text-light-on-surface-variant dark:text-dark-on-surface-variant truncate">
                {b.event} · {b.opening}
              </p>
            </button>
          ))}
        </div>

        {/* Move Notation */}
        <div className="h-[150px] overflow-y-auto rounded border border-light-outline-variant dark:border-dark-outline-variant bg-light-surface-container-low dark:bg-dark-surface-container p-gutter-sm flex flex-wrap content-start gap-1.5 font-mono text-mono-md tabular-nums">
          {game.moves.map((san, idx) => (
            <button
              key={idx}
              type="button"
              onClick={() => {
                setFollowLiveSse(false);
                setAutoPlaying(false);
                setPlyIdx(idx + 1);
              }}
              className={`px-1.5 py-0.5 rounded ${
                plyIdx === idx + 1 && !showingLiveSseBoard
                  ? 'bg-board-highlight text-light-on-surface font-bold'
                  : 'text-light-on-surface dark:text-dark-on-surface hover:bg-light-surface-container'
              }`}
            >
              {idx % 2 === 0 ? `${Math.floor(idx / 2) + 1}. ` : ''}
              {san}
            </button>
          ))}
        </div>

        <div className="grid grid-cols-4 gap-gutter-xs">
          <button
            type="button"
            aria-label="Start"
            onClick={() => {
              setFollowLiveSse(false);
              setAutoPlaying(false);
              setPlyIdx(0);
            }}
            className="flex items-center justify-center py-gutter-xs rounded border border-light-outline-variant dark:border-dark-outline-variant bg-light-surface-container-low dark:bg-dark-surface-container text-light-on-surface dark:text-dark-on-surface"
          >
            <span className="material-symbols-outlined text-[18px]" aria-hidden="true">
              first_page
            </span>
          </button>
          <button
            type="button"
            aria-label="Previous"
            onClick={() => {
              setFollowLiveSse(false);
              setAutoPlaying(false);
              setPlyIdx((p) => Math.max(0, p - 1));
            }}
            className="flex items-center justify-center py-gutter-xs rounded border border-light-outline-variant dark:border-dark-outline-variant bg-light-surface-container-low dark:bg-dark-surface-container text-light-on-surface dark:text-dark-on-surface"
          >
            <span className="material-symbols-outlined text-[18px]" aria-hidden="true">
              chevron_left
            </span>
          </button>
          <button
            type="button"
            aria-label="Next"
            onClick={() => {
              setFollowLiveSse(false);
              setAutoPlaying(false);
              setPlyIdx((p) => Math.min(game.moves.length, p + 1));
            }}
            className="flex items-center justify-center py-gutter-xs rounded border border-light-outline-variant dark:border-dark-outline-variant bg-light-surface-container-low dark:bg-dark-surface-container text-light-on-surface dark:text-dark-on-surface"
          >
            <span className="material-symbols-outlined text-[18px]" aria-hidden="true">
              chevron_right
            </span>
          </button>
          <button
            type="button"
            aria-label="End"
            onClick={() => {
              setFollowLiveSse(false);
              setAutoPlaying(false);
              setPlyIdx(game.moves.length);
            }}
            className="flex items-center justify-center py-gutter-xs rounded border border-light-outline-variant dark:border-dark-outline-variant bg-light-surface-container-low dark:bg-dark-surface-container text-light-on-surface dark:text-dark-on-surface"
          >
            <span className="material-symbols-outlined text-[18px]" aria-hidden="true">
              last_page
            </span>
          </button>
        </div>

        <div className="grid grid-cols-1 sm:grid-cols-2 gap-gutter-xs">
          <button
            type="button"
            onClick={() => {
              setFollowLiveSse(false);
              setAutoPlaying((a) => !a);
            }}
            className="py-gutter-xs px-gutter-md min-h-[40px] rounded bg-light-primary text-light-on-primary font-body text-label-lg hover:bg-light-primary-container transition-colors"
          >
            {autoPlaying ? 'Pause Replay' : 'Auto-Replay'}
          </button>
          {onAnalyzeGame && (
            <button
              type="button"
              onClick={() =>
                onAnalyzeGame(
                  game.moves,
                  `${game.white.name} vs ${game.black.name} (${game.event})`
                )
              }
              className="py-gutter-xs px-gutter-md min-h-[40px] rounded border border-light-primary dark:border-dark-primary text-light-primary dark:text-dark-primary font-headline text-label-md hover:bg-light-surface-variant dark:hover:bg-dark-surface-variant transition-colors"
            >
              Analyze in Review
            </button>
          )}
        </div>
      </aside>
    </div>
  );
};
