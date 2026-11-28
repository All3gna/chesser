import { Chess } from 'chess.js';
import type { Color, PieceSymbol, Square } from 'chess.js';
import { filterOffensiveLanguage } from '../src/utils/offensiveFilter.ts';

export type NonReservedPiece = 'b' | 'n' | 'p';

export function assignServerPlayerPiece(seed: string): NonReservedPiece {
  const pool: NonReservedPiece[] = ['n', 'b', 'p'];
  let hash = 0;
  for (let i = 0; i < seed.length; i++) {
    hash = (hash * 31 + seed.charCodeAt(i)) >>> 0;
  }
  return pool[hash % pool.length];
}

export interface ServerTimeControl {
  id: string;
  label: string;
  initialMs: number;
  incrementMs: number;
}

export const SERVER_TIME_CONTROLS: Record<string, ServerTimeControl> = {
  '1|0': { id: '1|0', label: '1|0 Bullet', initialMs: 60_000, incrementMs: 0 },
  '3|2': { id: '3|2', label: '3|2 Blitz', initialMs: 180_000, incrementMs: 2_000 },
  '5|0': { id: '5|0', label: '5|0 Blitz', initialMs: 300_000, incrementMs: 0 },
  '10|0': { id: '10|0', label: '10|0 Rapid', initialMs: 600_000, incrementMs: 0 },
};

export interface HubPlayer {
  id: string;
  name: string;
  rating: number;
  pieceLogo: NonReservedPiece;
  status: 'idle' | 'searching' | 'playing';
  roomId: string | null;
}

export interface SeekOffer {
  seekId: string;
  inviteCode: string;
  creatorId: string;
  creatorName: string;
  creatorRating: number;
  creatorPiece: NonReservedPiece;
  timeControlId: string;
  timeControlLabel: string;
  rated: boolean;
  preferredColor: 'w' | 'b' | 'random';
  isPrivate: boolean;
  createdAt: number;
}

export interface RoomChatEntry {
  id: string;
  senderId: string;
  senderName: string;
  pieceLogo: NonReservedPiece;
  text: string;
  timestamp: string;
}

export type GlobalChatChannel = 'global' | 'gm_only' | 'tactics';

export interface GlobalChatMessage {
  id: string;
  channel: GlobalChatChannel;
  senderId: string;
  senderName: string;
  rating: number;
  title?: string;
  isGm: boolean;
  pieceLogo: NonReservedPiece | 'k' | 'q' | 'r';
  text: string;
  filteredText: string;
  wasFiltered: boolean;
  timestamp: string;
  createdAt: number;
}

export interface RoomPublicState {
  roomId: string;
  inviteCode: string;
  timeControlId: string;
  timeControlLabel: string;
  rated: boolean;
  fen: string;
  moves: string[];
  lastMove: { from: string; to: string } | null;
  turn: Color;
  white: { id: string; name: string; rating: number; pieceLogo: NonReservedPiece };
  black: { id: string; name: string; rating: number; pieceLogo: NonReservedPiece };
  whiteMs: number;
  blackMs: number;
  incrementMs: number;
  clockStarted: boolean;
  lastTickAt: number;
  serverNow: number;
  status: 'active' | 'finished';
  winner: 'w' | 'b' | 'draw' | null;
  score: '1–0' | '0–1' | '½–½' | null;
  reason: string | null;
  drawOfferFrom: Color | null;
  chat: RoomChatEntry[];
  spectatorCount: number;
}

interface InternalRoom {
  roomId: string;
  inviteCode: string;
  timeControlId: string;
  timeControlLabel: string;
  rated: boolean;
  chess: Chess;
  moves: string[];
  lastMove: { from: string; to: string } | null;
  white: { id: string; name: string; rating: number; pieceLogo: NonReservedPiece };
  black: { id: string; name: string; rating: number; pieceLogo: NonReservedPiece };
  whiteMs: number;
  blackMs: number;
  incrementMs: number;
  clockStarted: boolean;
  lastTickAt: number;
  status: 'active' | 'finished';
  winner: 'w' | 'b' | 'draw' | null;
  score: '1–0' | '0–1' | '½–½' | null;
  reason: string | null;
  drawOfferFrom: Color | null;
  chat: RoomChatEntry[];
  spectators: Set<string>;
}

export interface LobbySnapshot {
  onlineCount: number;
  players: HubPlayer[];
  seeks: SeekOffer[];
  activeRooms: Array<{
    roomId: string;
    timeControlLabel: string;
    rated: boolean;
    whiteName: string;
    whiteRating: number;
    blackName: string;
    blackRating: number;
    moveCount: number;
  }>;
}

function sanitizeText(raw: unknown, fallback: string, maxLen: number): string {
  if (typeof raw !== 'string') return fallback;
  const cleaned = raw.replace(/\s+/g, ' ').trim().slice(0, maxLen);
  return cleaned || fallback;
}

function makeCode(seedNum: number): string {
  const alphabet = 'ABCDEFGHJKLMNPQRSTUVWXYZ23456789';
  let val = Math.abs(seedNum) + Date.now();
  let code = '';
  for (let i = 0; i < 6; i++) {
    code += alphabet[val % alphabet.length];
    val = Math.floor(val / alphabet.length) + (i + 7) * 13;
  }
  return code;
}

export class LiveChessHub {
  private players = new Map<string, HubPlayer>();
  private seeks = new Map<string, SeekOffer>();
  private rooms = new Map<string, InternalRoom>();
  private globalChat = new Map<GlobalChatChannel, GlobalChatMessage[]>();
  private counter = 100;

  constructor() {
    this.initGlobalChatSeed();
  }

  registerPlayer(
    clientId: string,
    profile?: { name?: string; rating?: number }
  ): HubPlayer {
    const existing = this.players.get(clientId);
    if (existing) return existing;

    const name = sanitizeText(profile?.name, `Player ${clientId.slice(-4)}`, 28);
    const rating =
      typeof profile?.rating === 'number' && Number.isFinite(profile.rating)
        ? Math.max(400, Math.min(3200, Math.round(profile.rating)))
        : 1842;

    const player: HubPlayer = {
      id: clientId,
      name,
      rating,
      pieceLogo: assignServerPlayerPiece(clientId),
      status: 'idle',
      roomId: null,
    };
    this.players.set(clientId, player);
    return player;
  }

  updateProfile(clientId: string, profile: { name?: string; rating?: number }): HubPlayer | null {
    const player = this.players.get(clientId);
    if (!player) return null;
    if (profile.name !== undefined) {
      player.name = sanitizeText(profile.name, player.name, 28);
    }
    if (typeof profile.rating === 'number' && Number.isFinite(profile.rating)) {
      player.rating = Math.max(400, Math.min(3200, Math.round(profile.rating)));
    }
    for (const seek of this.seeks.values()) {
      if (seek.creatorId === clientId) {
        seek.creatorName = player.name;
        seek.creatorRating = player.rating;
      }
    }
    return player;
  }

  cancelSeeksForPlayer(clientId: string): boolean {
    let removed = false;
    for (const [seekId, seek] of this.seeks.entries()) {
      if (seek.creatorId === clientId) {
        this.seeks.delete(seekId);
        removed = true;
      }
    }
    const player = this.players.get(clientId);
    if (player && player.status === 'searching') {
      player.status = 'idle';
    }
    return removed;
  }

  createSeek(
    clientId: string,
    opts: {
      timeControlId?: string;
      rated?: boolean;
      preferredColor?: 'w' | 'b' | 'random';
      isPrivate?: boolean;
    },
    now = Date.now()
  ): SeekOffer | null {
    const player = this.players.get(clientId);
    if (!player) return null;

    this.cancelSeeksForPlayer(clientId);
    const tc =
      SERVER_TIME_CONTROLS[opts.timeControlId ?? '3|2'] ?? SERVER_TIME_CONTROLS['3|2'];
    const preferredColor =
      opts.preferredColor === 'w' || opts.preferredColor === 'b'
        ? opts.preferredColor
        : 'random';

    this.counter += 1;
    const seek: SeekOffer = {
      seekId: `seek-${this.counter}-${now}`,
      inviteCode: makeCode(this.counter * 37),
      creatorId: player.id,
      creatorName: player.name,
      creatorRating: player.rating,
      creatorPiece: player.pieceLogo,
      timeControlId: tc.id,
      timeControlLabel: tc.label,
      rated: opts.rated !== false,
      preferredColor,
      isPrivate: Boolean(opts.isPrivate),
      createdAt: now,
    };

    player.status = 'searching';
    this.seeks.set(seek.seekId, seek);
    return seek;
  }

  quickFindOrQueue(
    clientId: string,
    opts: {
      timeControlId?: string;
      rated?: boolean;
      preferredColor?: 'w' | 'b' | 'random';
    },
    now = Date.now()
  ): { matchedRoom: RoomPublicState | null; seek: SeekOffer | null } {
    const tcId = SERVER_TIME_CONTROLS[opts.timeControlId ?? '3|2']?.id ?? '3|2';
    const wantRated = opts.rated !== false;

    for (const seek of this.seeks.values()) {
      if (
        !seek.isPrivate &&
        seek.creatorId !== clientId &&
        seek.timeControlId === tcId &&
        seek.rated === wantRated
      ) {
        const room = this.joinSeek(clientId, seek.seekId, now);
        if (room) {
          return { matchedRoom: room, seek: null };
        }
      }
    }

    const seek = this.createSeek(
      clientId,
      { timeControlId: tcId, rated: wantRated, preferredColor: opts.preferredColor, isPrivate: false },
      now
    );
    return { matchedRoom: null, seek };
  }

  joinSeek(clientId: string, seekIdOrCode: string, now = Date.now()): RoomPublicState | null {
    const joiner = this.players.get(clientId);
    if (!joiner) return null;

    const normalized = seekIdOrCode.trim().toUpperCase();
    let targetSeek: SeekOffer | undefined = this.seeks.get(seekIdOrCode);
    if (!targetSeek) {
      for (const s of this.seeks.values()) {
        if (s.inviteCode === normalized) {
          targetSeek = s;
          break;
        }
      }
    }
    if (!targetSeek) return null;
    if (targetSeek.creatorId === clientId) return null;

    const creator = this.players.get(targetSeek.creatorId);
    if (!creator) {
      this.seeks.delete(targetSeek.seekId);
      return null;
    }

    this.seeks.delete(targetSeek.seekId);
    this.cancelSeeksForPlayer(clientId);

    const tc =
      SERVER_TIME_CONTROLS[targetSeek.timeControlId] ?? SERVER_TIME_CONTROLS['3|2'];

    let creatorIsWhite: boolean;
    if (targetSeek.preferredColor === 'w') {
      creatorIsWhite = true;
    } else if (targetSeek.preferredColor === 'b') {
      creatorIsWhite = false;
    } else {
      creatorIsWhite = (this.counter + now) % 2 === 0;
    }

    const whitePlayer = creatorIsWhite ? creator : joiner;
    const blackPlayer = creatorIsWhite ? joiner : creator;

    this.counter += 1;
    const roomId = `room-${this.counter}-${now}`;

    const room: InternalRoom = {
      roomId,
      inviteCode: targetSeek.inviteCode,
      timeControlId: tc.id,
      timeControlLabel: tc.label,
      rated: targetSeek.rated,
      chess: new Chess(),
      moves: [],
      lastMove: null,
      white: {
        id: whitePlayer.id,
        name: whitePlayer.name,
        rating: whitePlayer.rating,
        pieceLogo: whitePlayer.pieceLogo,
      },
      black: {
        id: blackPlayer.id,
        name: blackPlayer.name,
        rating: blackPlayer.rating,
        pieceLogo: blackPlayer.pieceLogo,
      },
      whiteMs: tc.initialMs,
      blackMs: tc.initialMs,
      incrementMs: tc.incrementMs,
      clockStarted: false,
      lastTickAt: now,
      status: 'active',
      winner: null,
      score: null,
      reason: null,
      drawOfferFrom: null,
      chat: [],
      spectators: new Set(),
    };

    creator.status = 'playing';
    creator.roomId = roomId;
    joiner.status = 'playing';
    joiner.roomId = roomId;

    this.rooms.set(roomId, room);
    return this.toPublicRoom(room, now);
  }

  getRoom(roomId: string, now = Date.now()): RoomPublicState | null {
    const room = this.rooms.get(roomId);
    if (!room) return null;
    return this.toPublicRoom(room, now);
  }

  applyMove(
    clientId: string,
    roomId: string,
    moveInput: { from: string; to: string; promotion?: string },
    now = Date.now()
  ): { ok: true; room: RoomPublicState } | { ok: false; error: string } {
    const room = this.rooms.get(roomId);
    if (!room) return { ok: false, error: 'Room not found' };
    if (room.status !== 'active') return { ok: false, error: 'Match already finished' };

    const turn = room.chess.turn();
    const expectedPlayerId = turn === 'w' ? room.white.id : room.black.id;
    if (clientId !== expectedPlayerId) {
      return { ok: false, error: 'Not your turn' };
    }

    if (room.clockStarted) {
      const elapsed = Math.max(0, now - room.lastTickAt);
      if (turn === 'w') {
        room.whiteMs = Math.max(0, room.whiteMs - elapsed);
        if (room.whiteMs <= 0) {
          this.finishRoom(room, 'b', '0–1', 'White ran out of time', now);
          return { ok: true, room: this.toPublicRoom(room, now) };
        }
      } else {
        room.blackMs = Math.max(0, room.blackMs - elapsed);
        if (room.blackMs <= 0) {
          this.finishRoom(room, 'w', '1–0', 'Black ran out of time', now);
          return { ok: true, room: this.toPublicRoom(room, now) };
        }
      }
    }

    try {
      const res = room.chess.move({
        from: moveInput.from as Square,
        to: moveInput.to as Square,
        promotion: moveInput.promotion as PieceSymbol | undefined,
      });
      if (!res) {
        return { ok: false, error: 'Illegal chess move' };
      }

      if (turn === 'w') {
        room.whiteMs += room.incrementMs;
      } else {
        room.blackMs += room.incrementMs;
      }

      room.moves.push(res.san);
      room.lastMove = { from: res.from, to: res.to };
      room.clockStarted = true;
      room.lastTickAt = now;
      room.drawOfferFrom = null;

      if (room.chess.isGameOver()) {
        if (room.chess.isCheckmate()) {
          const winner: 'w' | 'b' = room.chess.turn() === 'b' ? 'w' : 'b';
          const score = winner === 'w' ? '1–0' : '0–1';
          this.finishRoom(room, winner, score, 'Checkmate', now);
        } else {
          const reason = room.chess.isStalemate()
            ? 'Stalemate'
            : room.chess.isThreefoldRepetition()
            ? 'Threefold repetition'
            : room.chess.isInsufficientMaterial()
            ? 'Insufficient material'
            : 'Draw by 50-move rule';
          this.finishRoom(room, 'draw', '½–½', reason, now);
        }
      }

      return { ok: true, room: this.toPublicRoom(room, now) };
    } catch {
      return { ok: false, error: 'Invalid move payload' };
    }
  }

  tickActiveClocks(now = Date.now()): RoomPublicState[] {
    const expiredRooms: RoomPublicState[] = [];
    for (const room of this.rooms.values()) {
      if (room.status !== 'active' || !room.clockStarted) continue;
      const elapsed = Math.max(0, now - room.lastTickAt);
      const turn = room.chess.turn();
      const remaining = (turn === 'w' ? room.whiteMs : room.blackMs) - elapsed;
      if (remaining <= 0) {
        if (turn === 'w') {
          room.whiteMs = 0;
          this.finishRoom(room, 'b', '0–1', 'White ran out of time', now);
        } else {
          room.blackMs = 0;
          this.finishRoom(room, 'w', '1–0', 'Black ran out of time', now);
        }
        expiredRooms.push(this.toPublicRoom(room, now));
      }
    }
    return expiredRooms;
  }

  offerDraw(clientId: string, roomId: string, now = Date.now()): RoomPublicState | null {
    const room = this.rooms.get(roomId);
    if (!room || room.status !== 'active') return null;
    const side: Color | null =
      room.white.id === clientId ? 'w' : room.black.id === clientId ? 'b' : null;
    if (!side) return null;
    room.drawOfferFrom = side;
    return this.toPublicRoom(room, now);
  }

  respondDraw(
    clientId: string,
    roomId: string,
    accept: boolean,
    now = Date.now()
  ): RoomPublicState | null {
    const room = this.rooms.get(roomId);
    if (!room || room.status !== 'active' || !room.drawOfferFrom) return null;
    const side: Color | null =
      room.white.id === clientId ? 'w' : room.black.id === clientId ? 'b' : null;
    if (!side || side === room.drawOfferFrom) return null;

    if (accept) {
      this.syncElapsedBeforeFinish(room, now);
      this.finishRoom(room, 'draw', '½–½', 'Draw agreed by mutual consent', now);
    } else {
      room.drawOfferFrom = null;
    }
    return this.toPublicRoom(room, now);
  }

  resign(clientId: string, roomId: string, now = Date.now()): RoomPublicState | null {
    const room = this.rooms.get(roomId);
    if (!room || room.status !== 'active') return null;
    const side: Color | null =
      room.white.id === clientId ? 'w' : room.black.id === clientId ? 'b' : null;
    if (!side) return null;

    this.syncElapsedBeforeFinish(room, now);
    const winner: 'w' | 'b' = side === 'w' ? 'b' : 'w';
    const score = winner === 'w' ? '1–0' : '0–1';
    this.finishRoom(
      room,
      winner,
      score,
      `${side === 'w' ? 'White' : 'Black'} resigned`,
      now
    );
    return this.toPublicRoom(room, now);
  }

  addChat(
    clientId: string,
    roomId: string,
    rawText: string,
    now = Date.now()
  ): RoomPublicState | null {
    const room = this.rooms.get(roomId);
    const player = this.players.get(clientId);
    if (!room || !player) return null;
    const text = sanitizeText(rawText, '', 240);
    if (!text) return null;

    room.chat.push({
      id: `pvp-msg-${now}-${Math.random().toString(36).slice(2, 6)}`,
      senderId: player.id,
      senderName: player.name,
      pieceLogo: player.pieceLogo,
      text,
      timestamp: new Date(now).toLocaleTimeString('en-US', {
        hour: '2-digit',
        minute: '2-digit',
        hour12: false,
      }),
    });
    if (room.chat.length > 80) {
      room.chat = room.chat.slice(-80);
    }
    return this.toPublicRoom(room, now);
  }

  spectateRoom(clientId: string, roomId: string, now = Date.now()): RoomPublicState | null {
    const room = this.rooms.get(roomId);
    if (!room) return null;
    room.spectators.add(clientId);
    return this.toPublicRoom(room, now);
  }

  removePlayer(clientId: string, now = Date.now()): RoomPublicState[] {
    const updatedRooms: RoomPublicState[] = [];
    this.cancelSeeksForPlayer(clientId);
    const player = this.players.get(clientId);
    this.players.delete(clientId);

    for (const room of this.rooms.values()) {
      room.spectators.delete(clientId);
      if (
        room.status === 'active' &&
        (room.white.id === clientId || room.black.id === clientId)
      ) {
        this.syncElapsedBeforeFinish(room, now);
        const winner: 'w' | 'b' = room.white.id === clientId ? 'b' : 'w';
        const score = winner === 'w' ? '1–0' : '0–1';
        this.finishRoom(
          room,
          winner,
          score,
          `${player?.name ?? 'Opponent'} disconnected`,
          now
        );
        updatedRooms.push(this.toPublicRoom(room, now));
      }
    }

    return updatedRooms;
  }

  getParticipants(roomId: string): string[] {
    const room = this.rooms.get(roomId);
    if (!room) return [];
    const ids = new Set<string>([room.white.id, room.black.id, ...room.spectators]);
    return Array.from(ids);
  }

  getLobbySnapshot(): LobbySnapshot {
    const publicSeeks = Array.from(this.seeks.values()).filter((s) => !s.isPrivate);
    const activeRooms = Array.from(this.rooms.values())
      .filter((r) => r.status === 'active')
      .map((r) => ({
        roomId: r.roomId,
        timeControlLabel: r.timeControlLabel,
        rated: r.rated,
        whiteName: r.white.name,
        whiteRating: r.white.rating,
        blackName: r.black.name,
        blackRating: r.black.rating,
        moveCount: r.moves.length,
      }));

    return {
      onlineCount: this.players.size,
      players: Array.from(this.players.values()),
      seeks: publicSeeks,
      activeRooms,
    };
  }

  private syncElapsedBeforeFinish(room: InternalRoom, now: number): void {
    if (!room.clockStarted || room.status !== 'active') return;
    const elapsed = Math.max(0, now - room.lastTickAt);
    if (room.chess.turn() === 'w') {
      room.whiteMs = Math.max(0, room.whiteMs - elapsed);
    } else {
      room.blackMs = Math.max(0, room.blackMs - elapsed);
    }
    room.lastTickAt = now;
  }

  private finishRoom(
    room: InternalRoom,
    winner: 'w' | 'b' | 'draw',
    score: '1–0' | '0–1' | '½–½',
    reason: string,
    now: number
  ): void {
    room.status = 'finished';
    room.winner = winner;
    room.score = score;
    room.reason = reason;
    room.lastTickAt = now;
    room.drawOfferFrom = null;

    const wPlayer = this.players.get(room.white.id);
    if (wPlayer && wPlayer.roomId === room.roomId) {
      wPlayer.status = 'idle';
      wPlayer.roomId = null;
    }
    const bPlayer = this.players.get(room.black.id);
    if (bPlayer && bPlayer.roomId === room.roomId) {
      bPlayer.status = 'idle';
      bPlayer.roomId = null;
    }
  }

  private toPublicRoom(room: InternalRoom, now: number): RoomPublicState {
    let whiteMs = room.whiteMs;
    let blackMs = room.blackMs;
    if (room.status === 'active' && room.clockStarted) {
      const elapsed = Math.max(0, now - room.lastTickAt);
      if (room.chess.turn() === 'w') {
        whiteMs = Math.max(0, whiteMs - elapsed);
      } else {
        blackMs = Math.max(0, blackMs - elapsed);
      }
    }

    return {
      roomId: room.roomId,
      inviteCode: room.inviteCode,
      timeControlId: room.timeControlId,
      timeControlLabel: room.timeControlLabel,
      rated: room.rated,
      fen: room.chess.fen(),
      moves: [...room.moves],
      lastMove: room.lastMove,
      turn: room.chess.turn(),
      white: room.white,
      black: room.black,
      whiteMs,
      blackMs,
      incrementMs: room.incrementMs,
      clockStarted: room.clockStarted,
      lastTickAt: room.lastTickAt,
      serverNow: now,
      status: room.status,
      winner: room.winner,
      score: room.score,
      reason: room.reason,
      drawOfferFrom: room.drawOfferFrom,
      chat: [...room.chat],
      spectatorCount: room.spectators.size,
    };
  }

  getGlobalChatHistory(): Record<GlobalChatChannel, GlobalChatMessage[]> {
    return {
      global: [...(this.globalChat.get('global') ?? [])],
      gm_only: [...(this.globalChat.get('gm_only') ?? [])],
      tactics: [...(this.globalChat.get('tactics') ?? [])],
    };
  }

  postGlobalChatMessage(
    clientId: string,
    channel: GlobalChatChannel,
    rawText: string,
    now = Date.now()
  ): { ok: true; message: GlobalChatMessage } | { ok: false; error: string; blockedReason?: string } {
    const player = this.players.get(clientId);
    if (!player) {
      return { ok: false, error: 'Player session not registered.' };
    }

    const trimmed = rawText.trim();
    if (!trimmed) {
      return { ok: false, error: 'Message cannot be empty.' };
    }
    if (trimmed.length > 400) {
      return { ok: false, error: 'Message exceeds maximum length (400 characters).' };
    }

    const isGm =
      player.rating >= 2600 ||
      player.name.toUpperCase().startsWith('GM') ||
      player.name.toLowerCase().includes('all 3gna') ||
      player.name.toLowerCase().includes('magnus') ||
      player.name.toLowerCase().includes('jesus') ||
      ((player.pieceLogo as string) === 'k' ||
       (player.pieceLogo as string) === 'q' ||
       (player.pieceLogo as string) === 'r');

    if (channel === 'gm_only' && !isGm) {
      return {
        ok: false,
        error: 'The GM-Only Lounge is reserved for verified Grandmasters (Rating ≥ 2600 or GM title). Spectating is open to all!',
      };
    }

    const modResult = filterOffensiveLanguage(trimmed);
    if (modResult.matchedTerms.length >= 3) {
      return {
        ok: false,
        error: 'Message blocked by arena moderation filter (FIDE Fair Play policy).',
        blockedReason: 'Multiple offensive terms detected',
      };
    }

    const timestamp = new Date(now).toLocaleTimeString('en-US', {
      hour: '2-digit',
      minute: '2-digit',
      hour12: false,
    });

    const msgId = `gchat-${now}-${Math.random().toString(36).slice(2, 7)}`;
    const message: GlobalChatMessage = {
      id: msgId,
      channel,
      senderId: player.id,
      senderName: player.name,
      rating: player.rating,
      title: isGm ? 'GM' : undefined,
      isGm,
      pieceLogo: player.pieceLogo,
      text: trimmed,
      filteredText: modResult.cleanText,
      wasFiltered: modResult.isOffensive,
      timestamp,
      createdAt: now,
    };

    const list = this.globalChat.get(channel) ?? [];
    list.push(message);
    if (list.length > 120) {
      list.splice(0, list.length - 120);
    }
    this.globalChat.set(channel, list);

    return { ok: true, message };
  }

  private initGlobalChatSeed(): void {
    const now = Date.now();
    const tMinus = (mins: number) =>
      new Date(now - mins * 60_000).toLocaleTimeString('en-US', {
        hour: '2-digit',
        minute: '2-digit',
        hour12: false,
      });

    this.globalChat.set('global', [
      {
        id: 'seed-g-1',
        channel: 'global',
        senderId: 'bot-marcus',
        senderName: 'Marcus Chen',
        rating: 1856,
        isGm: false,
        pieceLogo: 'n',
        text: 'Welcome to the global chess arena everyone! Anyone up for 3|2 blitz sparring?',
        filteredText: 'Welcome to the global chess arena everyone! Anyone up for 3|2 blitz sparring?',
        wasFiltered: false,
        timestamp: tMinus(28),
        createdAt: now - 28 * 60_000,
      },
      {
        id: 'seed-g-2',
        channel: 'global',
        senderId: 'user-elena',
        senderName: 'Elena Vance',
        rating: 1842,
        isGm: false,
        pieceLogo: 'n',
        text: 'Practicing the Queen’s Gambit Declined Orthodox lines today. The c5 break feels critical.',
        filteredText: 'Practicing the Queen’s Gambit Declined Orthodox lines today. The c5 break feels critical.',
        wasFiltered: false,
        timestamp: tMinus(22),
        createdAt: now - 22 * 60_000,
      },
      {
        id: 'seed-g-3',
        channel: 'global',
        senderId: 'bot-amara',
        senderName: 'Amara Okafor',
        rating: 1740,
        isGm: false,
        pieceLogo: 'b',
        text: 'Watch out for Grand Prix attacks if you play 1... c5! Sharp games today.',
        filteredText: 'Watch out for Grand Prix attacks if you play 1... c5! Sharp games today.',
        wasFiltered: false,
        timestamp: tMinus(15),
        createdAt: now - 15 * 60_000,
      },
      {
        id: 'seed-g-4',
        channel: 'global',
        senderId: 'bot-viktor',
        senderName: 'Viktor Morozov',
        rating: 2045,
        title: 'CM',
        isGm: false,
        pieceLogo: 'n',
        text: 'Master your rook endgames—active rooks on the 7th rank turn lost positions into wins.',
        filteredText: 'Master your rook endgames—active rooks on the 7th rank turn lost positions into wins.',
        wasFiltered: false,
        timestamp: tMinus(6),
        createdAt: now - 6 * 60_000,
      },
    ]);

    this.globalChat.set('gm_only', [
      {
        id: 'seed-gm-1',
        channel: 'gm_only',
        senderId: 'gm-jesus',
        senderName: 'Jesus',
        rating: 3820,
        title: 'GM',
        isGm: true,
        pieceLogo: 'k',
        text: 'The divine geometry of chess lies in total piece harmony. 1. e4 tests the ultimate truth of the center.',
        filteredText: 'The divine geometry of chess lies in total piece harmony. 1. e4 tests the ultimate truth of the center.',
        wasFiltered: false,
        timestamp: tMinus(45),
        createdAt: now - 45 * 60_000,
      },
      {
        id: 'seed-gm-2',
        channel: 'gm_only',
        senderId: 'gm-magnus',
        senderName: 'Magnus Carlsen',
        rating: 3720,
        title: 'GM',
        isGm: true,
        pieceLogo: 'q',
        text: 'In rapid and blitz, pressing minor imbalances in equal endgames is where the real fight begins. Don’t rush.',
        filteredText: 'In rapid and blitz, pressing minor imbalances in equal endgames is where the real fight begins. Don’t rush.',
        wasFiltered: false,
        timestamp: tMinus(30),
        createdAt: now - 30 * 60_000,
      },
      {
        id: 'seed-gm-3',
        channel: 'gm_only',
        senderId: 'all3gna',
        senderName: 'All 3gna',
        rating: 3680,
        title: 'GM',
        isGm: true,
        pieceLogo: 'r',
        text: 'Passed pawns on the 6th rank evaluate at +0.34 cp. 3-ply quiescence depth confirms high conversion rate in open files.',
        filteredText: 'Passed pawns on the 6th rank evaluate at +0.34 cp. 3-ply quiescence depth confirms high conversion rate in open files.',
        wasFiltered: false,
        timestamp: tMinus(18),
        createdAt: now - 18 * 60_000,
      },
      {
        id: 'seed-gm-4',
        channel: 'gm_only',
        senderId: 'gm-nisan',
        senderName: 'Nisan Akyol',
        rating: 2820,
        title: 'GM',
        isGm: true,
        pieceLogo: 'b',
        text: 'The Najdorf Sicilian is still the most double-edged weapon against 1. e4. Fearless tactical complications win matches.',
        filteredText: 'The Najdorf Sicilian is still the most double-edged weapon against 1. e4. Fearless tactical complications win matches.',
        wasFiltered: false,
        timestamp: tMinus(10),
        createdAt: now - 10 * 60_000,
      },
      {
        id: 'seed-gm-5',
        channel: 'gm_only',
        senderId: 'gm-esref',
        senderName: 'Esref Tek',
        rating: 2785,
        title: 'GM',
        isGm: true,
        pieceLogo: 'n',
        text: 'Seize the initiative early. Once the h-file opens toward the enemy king, never hesitate to sacrifice.',
        filteredText: 'Seize the initiative early. Once the h-file opens toward the enemy king, never hesitate to sacrifice.',
        wasFiltered: false,
        timestamp: tMinus(4),
        createdAt: now - 4 * 60_000,
      },
    ]);

    this.globalChat.set('tactics', [
      {
        id: 'seed-t-1',
        channel: 'tactics',
        senderId: 'fm-novak',
        senderName: 'FM Novak',
        rating: 2280,
        title: 'FM',
        isGm: false,
        pieceLogo: 'b',
        text: 'Key motif: look for pinned defenders first. A pinned knight cannot defend an adjacent bishop.',
        filteredText: 'Key motif: look for pinned defenders first. A pinned knight cannot defend an adjacent bishop.',
        wasFiltered: false,
        timestamp: tMinus(35),
        createdAt: now - 35 * 60_000,
      },
      {
        id: 'seed-t-2',
        channel: 'tactics',
        senderId: 'im-alvarez',
        senderName: 'IM Alvarez',
        rating: 2390,
        title: 'IM',
        isGm: false,
        pieceLogo: 'n',
        text: 'Decoy sacrifices on f7 or c7 frequently set up devastating family royal forks.',
        filteredText: 'Decoy sacrifices on f7 or c7 frequently set up devastating family royal forks.',
        wasFiltered: false,
        timestamp: tMinus(12),
        createdAt: now - 12 * 60_000,
      },
    ]);
  }
}
