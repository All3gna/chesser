import express from 'express';
import http from 'http';
import path from 'path';
import { fileURLToPath } from 'url';
import { WebSocketServer, WebSocket } from 'ws';
import { LiveChessHub } from './server/liveChessHub.ts';

const __filename = fileURLToPath(import.meta.url);
const __dirname = path.dirname(__filename);

const PORT = Number(process.env.PORT || 3000);
const IS_PROD = process.env.NODE_ENV === 'production';

// Strict allowlist for upstream public chess APIs (zero arbitrary URL fetching)
const LICHESS_BASE = 'https://lichess.org';
const CHESSCOM_BASE = 'https://api.chess.com';
const ALLOWLISTED_CHESSCOM_GMS = ['hikaru', 'magnuscarlsen', 'firouzja2003', 'fabianocaruana', 'danielnaroditsky'] as const;

async function fetchJsonWithTimeout<T>(url: string, timeoutMs = 5500, headers?: Record<string, string>): Promise<T | null> {
  const controller = new AbortController();
  const timer = setTimeout(() => controller.abort(), timeoutMs);
  try {
    const res = await fetch(url, {
      signal: controller.signal,
      headers: {
        'User-Agent': 'GrandSquareChessApp/1.0',
        Accept: 'application/json',
        ...headers,
      },
    });
    if (!res.ok) return null;
    return (await res.json()) as T;
  } catch {
    return null;
  } finally {
    clearTimeout(timer);
  }
}

async function fetchTextWithTimeout(url: string, timeoutMs = 6000, headers?: Record<string, string>): Promise<string | null> {
  const controller = new AbortController();
  const timer = setTimeout(() => controller.abort(), timeoutMs);
  try {
    const res = await fetch(url, {
      signal: controller.signal,
      headers: {
        'User-Agent': 'GrandSquareChessApp/1.0',
        ...headers,
      },
    });
    if (!res.ok) return null;
    return await res.text();
  } catch {
    return null;
  }
}

function isSafeHttpsUrl(raw: unknown): raw is string {
  if (typeof raw !== 'string') return false;
  try {
    const parsed = new URL(raw);
    return parsed.protocol === 'https:';
  } catch {
    return false;
  }
}

async function bootstrap() {
  const app = express();
  app.use(express.json({ limit: '64kb' }));

  const server = http.createServer(app);
  const hub = new LiveChessHub();

  // --- Live Streams & Public Chess Data Proxy Routes ---
  app.get('/api/health', (_req, res) => {
    res.json({ ok: true, onlinePlayers: hub.getLobbySnapshot().onlineCount });
  });

  app.get('/api/streams/lichess/tv', async (_req, res) => {
    const channels = await fetchJsonWithTimeout<
      Record<string, { gameId?: string; user?: { name?: string }; rating?: number }>
    >(`${LICHESS_BASE}/api/tv/channels`);

    if (!channels) {
      res.json({ games: [], fromLiveApi: false });
      return;
    }

    const targetKeys = ['best', 'classical', 'rapid', 'blitz', 'bullet'];
    const seen = new Set<string>();
    const picked: Array<{ key: string; gameId: string }> = [];

    for (const key of targetKeys) {
      const ch = channels[key];
      if (ch?.gameId && /^[a-zA-Z0-9]{6,16}$/.test(ch.gameId) && !seen.has(ch.gameId)) {
        seen.add(ch.gameId);
        picked.push({ key, gameId: ch.gameId });
      }
    }

    const games = await Promise.all(
      picked.slice(0, 5).map(async ({ key, gameId }) => {
        const g = await fetchJsonWithTimeout<Record<string, unknown>>(
          `${LICHESS_BASE}/game/export/${gameId}?moves=true&opening=true&evals=false&clocks=false`,
          5500
        );
        return g ? { channelKey: key, game: g } : null;
      })
    );

    const valid = games.filter((g) => g !== null);
    res.json({ games: valid, fromLiveApi: valid.length > 0 });
  });

  // Real-time Server-Sent Events stream for Lichess TV live moves
  app.get('/api/streams/lichess/live', (req, res) => {
    res.setHeader('Content-Type', 'text/event-stream');
    res.setHeader('Cache-Control', 'no-cache');
    res.setHeader('Connection', 'keep-alive');
    res.flushHeaders?.();

    let closed = false;
    const abortCtrl = new AbortController();

    const sendEvent = (event: string, data: unknown) => {
      if (closed) return;
      res.write(`event: ${event}\ndata: ${JSON.stringify(data)}\n\n`);
    };

    const startLichessStream = async () => {
      try {
        const upstream = await fetch(`${LICHESS_BASE}/api/tv/feed`, {
          signal: abortCtrl.signal,
          headers: { 'User-Agent': 'GrandSquareChessApp/1.0' },
        });
        if (!upstream.ok || !upstream.body) {
          sendEvent('status', { mode: 'fallback', message: 'Lichess live stream unavailable offline' });
          return;
        }
        sendEvent('status', { mode: 'live', message: 'Connected to live Lichess TV feed' });

        const reader = upstream.body.getReader();
        const decoder = new TextDecoder();
        let buffer = '';

        while (!closed) {
          const { value, done } = await reader.read();
          if (done) break;
          buffer += decoder.decode(value, { stream: true });
          const lines = buffer.split('\n');
          buffer = lines.pop() ?? '';
          for (const line of lines) {
            const trimmed = line.trim();
            if (!trimmed) continue;
            try {
              const payload = JSON.parse(trimmed) as { t?: string; d?: unknown };
              sendEvent('lichess_feed', payload);
            } catch {
              // ignore keepalive / partial frame
            }
          }
        }
      } catch {
        if (!closed) {
          sendEvent('status', { mode: 'fallback', message: 'Using local stream replay' });
        }
      }
    };

    void startLichessStream();

    const heartbeat = setInterval(() => {
      sendEvent('ping', { ts: Date.now() });
    }, 15_000);

    req.on('close', () => {
      closed = true;
      clearInterval(heartbeat);
      abortCtrl.abort();
      res.end();
    });
  });

  app.get('/api/streams/lichess/tournaments', async (_req, res) => {
    const data = await fetchJsonWithTimeout<Record<string, unknown>>(
      `${LICHESS_BASE}/api/tournament`
    );
    res.json({ data, fromLiveApi: Boolean(data) });
  });

  app.get('/api/streams/lichess/tournament/:id/games', async (req, res) => {
    const rawId = req.params.id;
    if (!/^[a-zA-Z0-9_-]{2,32}$/.test(rawId)) {
      res.status(400).json({ error: 'Invalid tournament ID' });
      return;
    }
    const ndjson = await fetchTextWithTimeout(
      `${LICHESS_BASE}/api/tournament/${encodeURIComponent(rawId)}/games?max=8&opening=true&evals=false&clocks=false`,
      6500,
      { Accept: 'application/x-ndjson' }
    );
    res.json({ ndjson: ndjson ?? '', fromLiveApi: Boolean(ndjson) });
  });

  app.get('/api/streams/chesscom', async (_req, res) => {
    const [streamersPayload, gmGamesResults] = await Promise.all([
      fetchJsonWithTimeout<{
        streamers?: Array<{
          username?: string;
          avatar?: string;
          twitch_url?: string;
          url?: string;
          is_live?: boolean;
          is_community_streamer?: boolean;
          platforms?: Array<{ type?: string; stream_url?: string; is_live?: boolean }>;
        }>;
      }>(`${CHESSCOM_BASE}/pub/streamers`, 5500),
      Promise.all(
        ALLOWLISTED_CHESSCOM_GMS.slice(0, 3).map((username) =>
          fetchJsonWithTimeout<{
            games?: Array<{
              url?: string;
              pgn?: string;
              time_class?: string;
              time_control?: string;
              white?: string;
              black?: string;
              fen?: string;
              turn?: string;
            }>;
          }>(`${CHESSCOM_BASE}/pub/player/${username}/games`, 4500)
        )
      ),
    ]);

    const liveStreamers = (streamersPayload?.streamers ?? [])
      .filter((s) => s.username && (s.is_live || s.platforms?.some((p) => p.is_live)))
      .slice(0, 12)
      .map((s) => {
        const livePlatform = s.platforms?.find((p) => p.is_live);
        const candidateUrl = livePlatform?.stream_url ?? s.twitch_url ?? s.url;
        return {
          username: s.username ?? 'ChessStreamer',
          isLive: true,
          platform: livePlatform?.type ?? 'Chess.com',
          streamUrl: isSafeHttpsUrl(candidateUrl) ? candidateUrl : 'https://www.chess.com/tv',
          profileUrl: isSafeHttpsUrl(s.url) ? s.url : 'https://www.chess.com/tv',
        };
      });

    const featuredGames = gmGamesResults
      .flatMap((resItem, idx) => {
        const gmName = ALLOWLISTED_CHESSCOM_GMS[idx];
        return (resItem?.games ?? []).slice(0, 2).map((g, gIdx) => ({
          id: `chesscom-${gmName}-${gIdx}`,
          gmUser: gmName,
          url: isSafeHttpsUrl(g.url) ? g.url : 'https://www.chess.com/tv',
          timeClass: g.time_class ?? 'daily',
          timeControl: g.time_control ?? 'Live',
          pgn: g.pgn ?? '',
          fen: g.fen ?? '',
        }));
      })
      .filter((g) => g.pgn || g.fen);

    res.json({
      streamers: liveStreamers,
      games: featuredGames,
      fromLiveApi: Boolean(streamersPayload),
    });
  });

  // --- Real-Time WebSocket Server for Live Player-vs-Player Matches & Global Chat ---
  const wss = new WebSocketServer({ server, path: '/ws' });
  const socketsByClientId = new Map<string, WebSocket>();
  let clientSeq = 1;

  const sendJson = (ws: WebSocket, type: string, payload: unknown) => {
    if (ws.readyState === WebSocket.OPEN) {
      ws.send(JSON.stringify({ type, payload }));
    }
  };

  // REST fallback routes for Global Chat
  app.get('/api/social/chat', (_req, res) => {
    res.json({ history: hub.getGlobalChatHistory() });
  });

  app.post('/api/social/chat', (req, res) => {
    const { channel, text, clientId, senderName, rating } = req.body ?? {};
    const id = typeof clientId === 'string' && clientId ? clientId : `user-${Date.now().toString(36)}`;
    hub.registerPlayer(id, {
      name: typeof senderName === 'string' ? senderName : 'Elena Vance',
      rating: typeof rating === 'number' ? rating : 1842,
    });
    const targetChannel =
      channel === 'gm_only' || channel === 'tactics' ? channel : 'global';
    const result = hub.postGlobalChatMessage(id, targetChannel, String(text ?? ''));
    if (result.ok) {
      for (const clientWs of socketsByClientId.values()) {
        sendJson(clientWs, 'global_chat:message', result.message);
      }
      res.json({ ok: true, message: result.message });
    } else {
      res.status(400).json({ ok: false, error: result.error, blockedReason: result.blockedReason });
    }
  });

  const broadcastLobby = () => {
    const snapshot = hub.getLobbySnapshot();
    for (const ws of socketsByClientId.values()) {
      sendJson(ws, 'lobby:state', snapshot);
    }
  };

  const broadcastRoom = (roomId: string, eventType: string, roomState: unknown) => {
    const participants = hub.getParticipants(roomId);
    for (const pid of participants) {
      const ws = socketsByClientId.get(pid);
      if (ws) sendJson(ws, eventType, roomState);
    }
  };

  wss.on('connection', (ws) => {
    clientSeq += 1;
    const clientId = `user-${Date.now().toString(36)}-${clientSeq}`;
    socketsByClientId.set(clientId, ws);

    const player = hub.registerPlayer(clientId, { name: `Guest ${clientSeq}`, rating: 1842 });
    sendJson(ws, 'session:welcome', {
      clientId,
      player,
      lobby: hub.getLobbySnapshot(),
    });
    sendJson(ws, 'global_chat:history', hub.getGlobalChatHistory());
    broadcastLobby();

    ws.on('message', (raw) => {
      let msg: { type?: string; payload?: Record<string, unknown> };
      try {
        msg = JSON.parse(raw.toString()) as { type?: string; payload?: Record<string, unknown> };
      } catch {
        return;
      }

      const payload = msg.payload ?? {};
      switch (msg.type) {
        case 'profile:update': {
          hub.updateProfile(clientId, {
            name: typeof payload.name === 'string' ? payload.name : undefined,
            rating: typeof payload.rating === 'number' ? payload.rating : undefined,
          });
          const updated = hub.registerPlayer(clientId);
          sendJson(ws, 'session:profile', updated);
          broadcastLobby();
          break;
        }
        case 'seek:create': {
          const seek = hub.createSeek(clientId, {
            timeControlId: typeof payload.timeControlId === 'string' ? payload.timeControlId : '3|2',
            rated: typeof payload.rated === 'boolean' ? payload.rated : true,
            preferredColor:
              payload.preferredColor === 'w' || payload.preferredColor === 'b'
                ? payload.preferredColor
                : 'random',
            isPrivate: Boolean(payload.isPrivate),
          });
          if (seek) {
            sendJson(ws, 'seek:created', seek);
            broadcastLobby();
          }
          break;
        }
        case 'seek:cancel': {
          hub.cancelSeeksForPlayer(clientId);
          sendJson(ws, 'seek:cancelled', {});
          broadcastLobby();
          break;
        }
        case 'match:quick_find': {
          const { matchedRoom, seek } = hub.quickFindOrQueue(clientId, {
            timeControlId: typeof payload.timeControlId === 'string' ? payload.timeControlId : '3|2',
            rated: typeof payload.rated === 'boolean' ? payload.rated : true,
            preferredColor:
              payload.preferredColor === 'w' || payload.preferredColor === 'b'
                ? payload.preferredColor
                : 'random',
          });
          if (matchedRoom) {
            broadcastRoom(matchedRoom.roomId, 'match:started', matchedRoom);
          } else if (seek) {
            sendJson(ws, 'seek:created', seek);
          }
          broadcastLobby();
          break;
        }
        case 'match:join_seek': {
          const codeOrId =
            typeof payload.seekId === 'string'
              ? payload.seekId
              : typeof payload.inviteCode === 'string'
              ? payload.inviteCode
              : '';
          const room = hub.joinSeek(clientId, codeOrId);
          if (room) {
            broadcastRoom(room.roomId, 'match:started', room);
            broadcastLobby();
          } else {
            sendJson(ws, 'match:error', { message: 'Challenge code not found or already taken.' });
          }
          break;
        }
        case 'match:spectate': {
          const roomId = typeof payload.roomId === 'string' ? payload.roomId : '';
          const room = hub.spectateRoom(clientId, roomId);
          if (room) {
            sendJson(ws, 'match:started', room);
          }
          break;
        }
        case 'game:move': {
          const roomId = typeof payload.roomId === 'string' ? payload.roomId : '';
          const from = typeof payload.from === 'string' ? payload.from : '';
          const to = typeof payload.to === 'string' ? payload.to : '';
          const promotion = typeof payload.promotion === 'string' ? payload.promotion : undefined;
          const result = hub.applyMove(clientId, roomId, { from, to, promotion });
          if (result.ok) {
            broadcastRoom(roomId, 'game:state', result.room);
            if (result.room.status === 'finished') broadcastLobby();
          } else {
            sendJson(ws, 'match:error', { message: result.error });
          }
          break;
        }
        case 'game:offer_draw': {
          const roomId = typeof payload.roomId === 'string' ? payload.roomId : '';
          const room = hub.offerDraw(clientId, roomId);
          if (room) broadcastRoom(roomId, 'game:state', room);
          break;
        }
        case 'game:respond_draw': {
          const roomId = typeof payload.roomId === 'string' ? payload.roomId : '';
          const accept = Boolean(payload.accept);
          const room = hub.respondDraw(clientId, roomId, accept);
          if (room) {
            broadcastRoom(roomId, 'game:state', room);
            if (room.status === 'finished') broadcastLobby();
          }
          break;
        }
        case 'game:resign': {
          const roomId = typeof payload.roomId === 'string' ? payload.roomId : '';
          const room = hub.resign(clientId, roomId);
          if (room) {
            broadcastRoom(roomId, 'game:state', room);
            broadcastLobby();
          }
          break;
        }
        case 'game:chat': {
          const roomId = typeof payload.roomId === 'string' ? payload.roomId : '';
          const text = typeof payload.text === 'string' ? payload.text : '';
          const room = hub.addChat(clientId, roomId, text);
          if (room) broadcastRoom(roomId, 'game:state', room);
          break;
        }
        case 'global_chat:history': {
          sendJson(ws, 'global_chat:history', hub.getGlobalChatHistory());
          break;
        }
        case 'global_chat:send': {
          const channel =
            payload.channel === 'gm_only' || payload.channel === 'tactics'
              ? payload.channel
              : 'global';
          const text = typeof payload.text === 'string' ? payload.text : '';
          const result = hub.postGlobalChatMessage(clientId, channel, text);
          if (result.ok) {
            for (const clientWs of socketsByClientId.values()) {
              sendJson(clientWs, 'global_chat:message', result.message);
            }
          } else {
            sendJson(ws, 'global_chat:error', { error: result.error, channel });
          }
          break;
        }
        default:
          break;
      }
    });

    ws.on('close', () => {
      socketsByClientId.delete(clientId);
      const finishedRooms = hub.removePlayer(clientId);
      for (const room of finishedRooms) {
        broadcastRoom(room.roomId, 'game:state', room);
      }
      broadcastLobby();
    });
  });

  // Authoritative server clock flag checker (250ms)
  setInterval(() => {
    const expired = hub.tickActiveClocks(Date.now());
    for (const room of expired) {
      broadcastRoom(room.roomId, 'game:state', room);
    }
    if (expired.length > 0) {
      broadcastLobby();
    }
  }, 250);

  // --- Vite Dev Middleware or Static Production Serve ---
  if (!IS_PROD) {
    const { createServer: createViteServer } = await import('vite');
    const vite = await createViteServer({
      server: { middlewareMode: true },
      appType: 'spa',
    });
    app.use(vite.middlewares);
  } else {
    const distDir = path.resolve(__dirname, 'dist');
    app.use(express.static(distDir));
    app.get('*', (_req, res) => {
      res.sendFile(path.join(distDir, 'index.html'));
    });
  }

  server.listen(PORT, '0.0.0.0', () => {
    console.log(`GrandSquare server running at http://0.0.0.0:${PORT}`);
  });
}

void bootstrap();
