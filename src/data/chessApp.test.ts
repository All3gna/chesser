import test from 'node:test';
import assert from 'node:assert/strict';
import { Chess } from 'chess.js';
import {
  assignUserPieceLogo,
  CHESS_PUZZLES,
  DAILY_PUZZLES,
  GM_ROSTER,
  isAll3gnaBot,
  isTopThreeReservedPiece,
  MASTER_BROADCASTS,
  OPPONENTS,
  QGD_INITIAL_MOVES,
  QGD_PRE_18_FEN,
} from './matchData';
import {
  computePuzzleRatingDelta,
  FALLBACK_LICHESS_GAMES,
  parseLichessPuzzlePayload,
  parseNdjsonLines,
} from './lichessLiveApi';
import { analyzeMatchMoves, parseMovesForReview } from './matchHistoryData';
import { generateGmReply, getGmWelcomeMessage } from './gmChatData';
import { BOARD_THEMES, PIECE_DESIGNS } from './chessThemes';
import { formatMatchClock, isUrgentClock } from '../utils/clock';
import { assignServerPlayerPiece, LiveChessHub } from '../../server/liveChessHub';
import { containsOffensiveLanguage, filterOffensiveLanguage } from '../utils/offensiveFilter';

test('GM personality chat produces themed greetings and contextual replies for Jesus, Magnus, and All 3gna', () => {
  const jesus = GM_ROSTER.find((g) => g.id === 'gm-jesus')!;
  const magnus = GM_ROSTER.find((g) => g.id === 'gm-magnus')!;
  const all3gna = GM_ROSTER.find((g) => g.id === 'all3gna')!;

  assert.ok(getGmWelcomeMessage(jesus).text.includes('3820'));
  assert.ok(getGmWelcomeMessage(magnus).text.includes('3720'));
  assert.ok(getGmWelcomeMessage(all3gna).text.includes('All 3gna'));

  const jesusOpening = generateGmReply(jesus, 'Which opening should I play?', 1842, 0);
  const magnusEndgame = generateGmReply(magnus, 'How do you win endgames?', 1842, 0);
  const all3gnaTactic = generateGmReply(all3gna, 'What is your tactic search depth?', 1842, 0);

  assert.ok(jesusOpening.toLowerCase().includes('e4') || jesusOpening.toLowerCase().includes('center'));
  assert.ok(magnusEndgame.toLowerCase().includes('rook') || magnusEndgame.toLowerCase().includes('weakness'));
  assert.ok(all3gnaTactic.toLowerCase().includes('quiescence'));
});

test('all CHESS_PUZZLES and DAILY_PUZZLES have legal FENs and legal solution sequences', () => {
  assert.ok(CHESS_PUZZLES.length >= 25, `Expected >=25 rated puzzles, got ${CHESS_PUZZLES.length}`);
  for (const puzzle of [...CHESS_PUZZLES, ...DAILY_PUZZLES]) {
    const chess = new Chess(puzzle.fen);
    assert.ok(puzzle.solutionSan.length >= 1, `Puzzle ${puzzle.id} has empty solution`);
    for (const san of puzzle.solutionSan) {
      const move = chess.move(san);
      assert.ok(move, `Illegal move "${san}" in puzzle ${puzzle.id} (${puzzle.title})`);
    }
  }
});

test('QGD initial match moves and fallback Lichess/Master broadcast games are 100% legal', () => {
  const qgd = new Chess(QGD_PRE_18_FEN);
  for (const san of QGD_INITIAL_MOVES) {
    assert.ok(qgd.move(san), `Illegal QGD move ${san}`);
  }

  for (const game of [...MASTER_BROADCASTS, ...FALLBACK_LICHESS_GAMES]) {
    const board = new Chess();
    for (const san of game.moves) {
      assert.ok(board.move(san), `Illegal move ${san} in ${game.id}`);
    }
  }
});

test('GM roster has all 7 requested GMs in strict strength order and all bots carry GM title', () => {
  const expectedOrder = [
    'Jesus',
    'Magnus Carlsen',
    'All 3gna',
    'Nisan Akyol',
    'Esref Tek',
    'Lionel Messi',
    'Cristiano Ronaldo',
  ];

  assert.equal(GM_ROSTER.length, expectedOrder.length);
  for (let i = 0; i < expectedOrder.length; i++) {
    assert.equal(GM_ROSTER[i].name, expectedOrder[i]);
    assert.equal(GM_ROSTER[i].title, 'GM');
    if (i > 0) {
      assert.ok(
        GM_ROSTER[i - 1].rating > GM_ROSTER[i].rating,
        `${GM_ROSTER[i - 1].name} (${GM_ROSTER[i - 1].rating}) should outrank ${GM_ROSTER[i].name} (${GM_ROSTER[i].rating})`
      );
    }
  }

  const allEngineAndTitledBots = OPPONENTS.filter(
    (o) =>
      o.category === 'best_engines' ||
      o.category === 'beta_engines' ||
      o.category === 'titled_masters'
  );
  for (const bot of allEngineAndTitledBots) {
    assert.equal(bot.title, 'GM', `Bot ${bot.name} must have GM title`);
  }

  assert.equal(isAll3gnaBot('all3gna'), true);
  assert.equal(isAll3gnaBot('All 3gna'), true);
  assert.equal(isAll3gnaBot('Magnus Carlsen'), false);
});

test('Lichess puzzle payload converter and Elo delta calculator work accurately', () => {
  const converted = parseLichessPuzzlePayload({
    game: { pgn: '1. e4 e5 2. Nf3 Nc6 3. Bb5 a6' },
    puzzle: {
      id: 'test99',
      rating: 1920,
      themes: ['pin', 'middlegame'],
      initialPly: 5,
      solution: ['b5a4', 'g8f6'],
    },
  });

  assert.ok(converted);
  assert.equal(converted.theme, 'Pins');
  assert.equal(converted.solutionSan[0], 'Ba4');
  assert.equal(converted.solutionSan[1], 'Nf6');

  assert.ok(computePuzzleRatingDelta(1800, 2000, true) > 10);
  assert.ok(computePuzzleRatingDelta(1800, 1600, false) < -10);

  const ndjson = parseNdjsonLines<{ id: string }>('{"id":"a"}\n\n{"id":"b"}\n');
  assert.deepEqual(ndjson, [{ id: 'a' }, { id: 'b' }]);
});

test('Game Review analyzer classifies moves, computes accuracy & estimated performance rating', () => {
  const parsed = parseMovesForReview('1. e4 e5 2. Nf3 Nc6 3. Bc4 Bc5 4. c3 Nf6');
  assert.equal(parsed.error, undefined);
  assert.equal(parsed.moves.length, 8);

  const summary = analyzeMatchMoves({
    id: 'test-game',
    date: 'Today',
    opponent: 'GM All 3gna',
    opponentRating: 2700,
    userColor: 'w',
    result: 'Win',
    score: '1–0',
    reason: 'Checkmate',
    timeControl: '3|2 Blitz',
    rated: true,
    ratingAfter: 1855,
    ratingDelta: 13,
    opening: 'Italian Game',
    moves: MASTER_BROADCASTS[0].moves,
  });

  assert.equal(summary.moves.length, MASTER_BROADCASTS[0].moves.length);
  assert.ok(summary.whiteAccuracy >= 25 && summary.whiteAccuracy <= 99.6);
  assert.ok(summary.blackAccuracy >= 25 && summary.blackAccuracy <= 99.6);
  assert.ok(summary.whiteEstimatedRating >= 400);
});

test('Top 3 GMs hold exclusively reserved King/Queen/Rook logos while others and live users receive b/n/p', () => {
  const jesus = OPPONENTS.find((o) => o.id === 'gm-jesus')!;
  const magnus = OPPONENTS.find((o) => o.id === 'gm-magnus')!;
  const all3gna = OPPONENTS.find((o) => o.id === 'all3gna')!;

  assert.equal(jesus.pieceLogo, 'k');
  assert.equal(magnus.pieceLogo, 'q');
  assert.equal(all3gna.pieceLogo, 'r');

  const top3Ids = new Set(['gm-jesus', 'gm-magnus', 'all3gna']);
  for (const opp of OPPONENTS) {
    assert.ok(opp.pieceLogo, `Opponent ${opp.name} missing pieceLogo`);
    if (!top3Ids.has(opp.id)) {
      assert.equal(
        isTopThreeReservedPiece(opp.pieceLogo),
        false,
        `${opp.name} must not receive reserved piece ${opp.pieceLogo}`
      );
      assert.ok(['b', 'n', 'p'].includes(opp.pieceLogo));
    }
  }

  for (const seed of ['alice', 'bob', 'carol', 'elena-vance', 'user-42']) {
    const clientAssigned = assignUserPieceLogo(seed);
    const serverAssigned = assignServerPlayerPiece(seed);
    assert.ok(['b', 'n', 'p'].includes(clientAssigned));
    assert.ok(['b', 'n', 'p'].includes(serverAssigned));
    assert.equal(isTopThreeReservedPiece(clientAssigned), false);
    assert.equal(isTopThreeReservedPiece(serverAssigned), false);
  }
});

test('Theme catalog offers 20 unique piece designs and 20 unique board themes', () => {
  assert.equal(PIECE_DESIGNS.length, 20);
  assert.equal(BOARD_THEMES.length, 20);

  const pieceIds = new Set(PIECE_DESIGNS.map((p) => p.id));
  const boardIds = new Set(BOARD_THEMES.map((b) => b.id));
  assert.equal(pieceIds.size, 20);
  assert.equal(boardIds.size, 20);
});

test('formatMatchClock displays MM:SS at or above 1 minute and SS.ts below 1 minute', () => {
  assert.equal(formatMatchClock(180_000), '03:00');
  assert.equal(formatMatchClock(134_600), '02:14');
  assert.equal(formatMatchClock(60_000), '01:00');
  assert.equal(isUrgentClock(60_000), false);

  assert.equal(formatMatchClock(59_900), '59.9s');
  assert.equal(formatMatchClock(9_400), '09.4s');
  assert.equal(formatMatchClock(0), '00.0s');
  assert.equal(isUrgentClock(59_900), true);
  assert.equal(isUrgentClock(0), false);
});

test('LiveChessHub handles real-time multiplayer pairing, server-authoritative moves, clocks, and resignation', () => {
  let fakeNow = 1_000_000;
  const hub = new LiveChessHub();

  const p1 = hub.registerPlayer('client-1', { name: 'Alice', rating: 1850 });
  const p2 = hub.registerPlayer('client-2', { name: 'Bob', rating: 1880 });
  assert.equal(isTopThreeReservedPiece(p1.pieceLogo), false);
  assert.equal(isTopThreeReservedPiece(p2.pieceLogo), false);

  const seekRes = hub.quickFindOrQueue(
    'client-1',
    { timeControlId: '3|2', rated: true, preferredColor: 'w' },
    fakeNow
  );
  assert.ok(seekRes.seek);
  assert.equal(seekRes.matchedRoom, null);

  const pairRes = hub.quickFindOrQueue(
    'client-2',
    { timeControlId: '3|2', rated: true, preferredColor: 'random' },
    fakeNow
  );
  assert.ok(pairRes.matchedRoom);
  if (!pairRes.matchedRoom) return;

  const roomId = pairRes.matchedRoom.roomId;
  assert.equal(pairRes.matchedRoom.white.id, 'client-1');
  assert.equal(pairRes.matchedRoom.black.id, 'client-2');

  // Black trying to move out of turn is rejected
  const illegalTurn = hub.applyMove('client-2', roomId, { from: 'e7', to: 'e5' }, fakeNow);
  assert.equal(illegalTurn.ok, false);

  // White plays e2 -> e4 (clock hasn't started until first move; increment +2000ms added)
  fakeNow += 2_500;
  const move1 = hub.applyMove('client-1', roomId, { from: 'e2', to: 'e4' }, fakeNow);
  assert.equal(move1.ok, true);
  if (move1.ok) {
    assert.deepEqual(move1.room.moves, ['e4']);
    assert.equal(move1.room.whiteMs, 182_000);
  }

  // Black plays e7 -> e5 after 3.0s elapsed on Black's running clock
  fakeNow += 3_000;
  const move2 = hub.applyMove('client-2', roomId, { from: 'e7', to: 'e5' }, fakeNow);
  assert.equal(move2.ok, true);
  if (move2.ok) {
    assert.deepEqual(move2.room.moves, ['e4', 'e5']);
    assert.equal(move2.room.blackMs, 179_000);
  }

  // Resign concludes game with White victory
  const resigned = hub.resign('client-2', roomId, fakeNow);
  assert.ok(resigned);
  assert.equal(resigned.status, 'finished');
  assert.equal(resigned.score, '1–0');
  assert.equal(resigned.winner, 'w');
});

test('filterOffensiveLanguage masks profane words and detects offensive terms while preserving valid chess analysis', () => {
  const cleanMessage = 'Playing the Queen’s Gambit Orthodox line with active rooks on the open file.';
  const cleanResult = filterOffensiveLanguage(cleanMessage);
  assert.equal(cleanResult.isOffensive, false);
  assert.equal(cleanResult.cleanText, cleanMessage);
  assert.equal(containsOffensiveLanguage(cleanMessage), false);

  const toxicMessage = 'You are a fucking idiot cheat trash';
  const toxicResult = filterOffensiveLanguage(toxicMessage);
  assert.equal(toxicResult.isOffensive, true);
  assert.ok(toxicResult.cleanText.includes('****') || toxicResult.cleanText.includes('*******'));
  assert.equal(toxicResult.cleanText.toLowerCase().includes('fucking'), false);
  assert.equal(containsOffensiveLanguage(toxicMessage), true);
});

test('LiveChessHub global chat enforces channel permissions, GM lounge restrictions, and fair-play moderation', () => {
  const hub = new LiveChessHub();
  hub.registerPlayer('club-user-1', { name: 'Elena Vance', rating: 1842 });
  hub.registerPlayer('gm-user-1', { name: 'GM All 3gna', rating: 3680 });

  // History seed is initialized with all 3 channels
  const initialHistory = hub.getGlobalChatHistory();
  assert.ok(initialHistory.global.length > 0);
  assert.ok(initialHistory.gm_only.length > 0);
  assert.ok(initialHistory.tactics.length > 0);

  // Club player can post freely to #global and #tactics
  const globalPost = hub.postGlobalChatMessage('club-user-1', 'global', 'Excited for today’s blitz matches!');
  assert.equal(globalPost.ok, true);
  if (globalPost.ok) {
    assert.equal(globalPost.message.senderName, 'Elena Vance');
    assert.equal(globalPost.message.channel, 'global');
    assert.equal(globalPost.message.isGm, false);
  }

  const tacticsPost = hub.postGlobalChatMessage('club-user-1', 'tactics', 'Sacrificing on h7 tears down the king shield.');
  assert.equal(tacticsPost.ok, true);

  // Club player posting to #gm_only is strictly rejected with a clear message
  const rejectedGmPost = hub.postGlobalChatMessage('club-user-1', 'gm_only', 'Let me join the GM discussion!');
  assert.equal(rejectedGmPost.ok, false);
  if (!rejectedGmPost.ok) {
    assert.ok(rejectedGmPost.error.includes('Grandmasters'));
    assert.ok(rejectedGmPost.error.includes('2600'));
  }

  // Verified GM (rating 3680 or GM name) can post to #gm_only
  const allowedGmPost = hub.postGlobalChatMessage('gm-user-1', 'gm_only', 'Quiescence search evaluation: +0.48 centipawns.');
  assert.equal(allowedGmPost.ok, true);
  if (allowedGmPost.ok) {
    assert.equal(allowedGmPost.message.senderName, 'GM All 3gna');
    assert.equal(allowedGmPost.message.channel, 'gm_only');
    assert.equal(allowedGmPost.message.isGm, true);
  }

  // Offensive words are filtered and masked in message payload
  const filteredPost = hub.postGlobalChatMessage('club-user-1', 'global', 'That blunder was bullshit');
  assert.equal(filteredPost.ok, true);
  if (filteredPost.ok) {
    assert.equal(filteredPost.message.wasFiltered, true);
    assert.ok(filteredPost.message.filteredText.includes('********') || filteredPost.message.filteredText.includes('****'));
  }
});

