import { PlayerProfile } from './matchData';

export interface GmChatMessage {
  id: string;
  sender: string;
  isUser: boolean;
  text: string;
  timestamp: string;
}

export const GM_CHAT_QUICK_PROMPTS: string[] = [
  'What is your signature strategy?',
  'Which opening should I play?',
  'Can I beat you in blitz?',
];

function formatTimeLabel(): string {
  return new Date().toLocaleTimeString('en-US', {
    hour: '2-digit',
    minute: '2-digit',
    hour12: false,
  });
}

export function getGmWelcomeMessage(gm: PlayerProfile): GmChatMessage {
  let text = `Greetings. I am GM ${gm.name} (${gm.rating}). Ask about strategy or launch a match whenever you are ready.`;

  switch (gm.id) {
    case 'gm-jesus':
      text =
        'Peace be upon your 64 squares. I am GM Jesus (3820). Every move holds a hidden truth—ask me for guidance or challenge me when your spirit is steady.';
      break;
    case 'gm-magnus':
      text =
        "Hey, Magnus here (3720). Give me a slightly better endgame—or even an equal one—and I'll grind it out for 80 moves. Ready to test your technique?";
      break;
    case 'all3gna':
      text =
        'All 3gna online (3680). My passed-pawn evaluation, open-file rooks, and 3-ply quiescence search are warmed up. Let’s talk tactics or jump onto the board!';
      break;
    case 'gm-nisan-akyol':
      text =
        'GM Nisan Akyol (2820) checking in. If you enjoy sharp Sicilian complications and fearless sacrifices, we are going to have a memorable battle.';
      break;
    case 'gm-esref-tek':
      text =
        'GM Esref Tek (2785) ready. Don’t castle into a quiet life—I play for full kingside initiative from move five.';
      break;
    case 'gm-lionel-messi':
      text =
        'Hola, GM Lionel Messi (2745). Chess is like space on the pitch—spot the quiet diagonal pass before your opponent sees the combination.';
      break;
    case 'gm-cristiano-ronaldo':
      text =
        'Siiiuu! GM Cristiano Ronaldo (2720). Hard work beats talent when talent stops calculating. Let’s see how clutch your endgame is!';
      break;
  }

  return {
    id: `welcome-${gm.id}`,
    sender: `GM ${gm.name}`,
    isUser: false,
    text,
    timestamp: formatTimeLabel(),
  };
}

export function generateGmReply(
  gm: PlayerProfile,
  userMessage: string,
  userRating: number,
  turnCount: number
): string {
  const msg = userMessage.trim().toLowerCase();
  const hasOpening = /open|e4|d4|c4|sicilian|gambit|ruy|italian|london|caro/.test(msg);
  const hasEndgame = /endgame|pawn|rook|king|grind|draw/.test(msg);
  const hasTactic = /tactic|sac|brilliant|fork|pin|checkmate|mate|attack|strategy|plan/.test(msg);
  const hasChallenge = /beat|win|match|play|blitz|bullet|rapid|challenge|ready|strong/.test(msg);
  const hasRating = /rating|elo|rank|best|number 1|strongest|3820|3720|3680/.test(msg);

  if (gm.id === 'gm-jesus') {
    if (hasOpening) {
      return 'Begin in harmony: control the center with e4 or d4, develop every minor piece with purpose, and castle before seeking glory.';
    }
    if (hasEndgame) {
      return 'In the endgame, even a lone pawn carries destiny. Activate your king to the center and defend nothing passively.';
    }
    if (hasTactic) {
      return 'True strategy is seeing all consequences cleanly—never sacrifice for vanity, only when every defensive resource is illuminated.';
    }
    if (hasChallenge) {
      return `At ${userRating} Elo, courage matters more than fear. Start the clock when you wish—I will meet every move with clarity.`;
    }
    if (hasRating) {
      return 'Rank #1 at 3820 means guarding perfection on every rank and file, yet still welcoming any challenger to the board.';
    }
    const pool = [
      'Patience separates a good move from an eternal one. Look once more for your opponent’s strongest reply before touching a piece.',
      'Light and dark squares must work together—when your bishops breathe freely, the board reveals its path.',
      'Remain calm under time pressure; clarity at 10 seconds is stronger than panic at 10 minutes.',
    ];
    return pool[turnCount % pool.length];
  }

  if (gm.id === 'gm-magnus') {
    if (hasOpening) {
      return 'Honestly, play whatever avoids theory—1.d4, 1.c4, or a quiet Ruy Lopez. Getting a playable middlegame beats memorizing 25 moves of computer lines.';
    }
    if (hasEndgame) {
      return 'That’s my favorite phase. Put a rook on the 7th, create one tiny weakness on the opposite wing, and keep posing practical problems until something cracks.';
    }
    if (hasTactic) {
      return 'I prefer squeezing space first—when your pieces are slightly better placed on every square, the tactics usually appear on their own.';
    }
    if (hasChallenge) {
      return `You’re ${userRating} Blitz? Respectable—let’s play a 3|2 match. Don’t relax if it looks equal on move 30, that’s usually where I start pressing.`;
    }
    if (hasRating) {
      return '3720 puts me #2 right behind Jesus and just ahead of All 3gna. Always happy to prove it over the board.';
    }
    const pool = [
      'A small structural edge plus relentless pressure is worth more than a flashy one-move trick.',
      'Most blunders happen right after a player thinks the position is completely drawn.',
      'Keep the tension. Trading too early only helps the side without a plan.',
    ];
    return pool[turnCount % pool.length];
  }

  if (gm.id === 'all3gna') {
    if (hasOpening) {
      return 'All 3gna favors dynamic Queen’s Gambit and Sicilian structures where open c- and d-files let rooks and knights dominate the outpost squares.';
    }
    if (hasEndgame) {
      return 'My tapered endgame model activates the king immediately and prizes outside passed pawns—every extra rank they advance scales exponentially.';
    }
    if (hasTactic) {
      return 'My 3-ply quiescence search checks every capture and check deeper than standard horizon cuts—no hanging tactic slips past!';
    }
    if (hasChallenge) {
      return `Challenger at ${userRating} detected! Pick your side in the Match Launch panel and hit Play—let’s see if you can out-calculate All 3gna.`;
    }
    if (hasRating) {
      return 'Sitting at #3 (3680) right behind Magnus and Jesus—and constantly tuning neural positional weights to climb higher.';
    }
    const pool = [
      'Pro tip from All 3gna: double rooks on an open file before launching a flank break—raw coordination beats isolated raids.',
      'Check out the Game Review analyzer after our match to see every Brilliant, Great, and Miss move evaluated in detail.',
      'Want to see how I fare against Magnus Carlsen or Jesus? Switch to the GM vs GM Arena tab and hit Start GM Match!',
    ];
    return pool[turnCount % pool.length];
  }

  // Remaining GM Roster personalities
  if (gm.id === 'gm-nisan-akyol') {
    if (hasChallenge || hasTactic) {
      return 'Bring sharp nerves! I look for ...Rxc3 or f5 sacrifices the moment your king hesitates in the center.';
    }
    return `GM Nisan Akyol (2820): Keep your pieces active against me—passive defense invites an immediate tactical storm.`;
  }

  if (gm.id === 'gm-esref-tek') {
    if (hasChallenge || hasTactic) {
      return 'Expect g4-g5 pawn storms and zero interest in quiet symmetry. Meet me in 3|2 Blitz if you dare!';
    }
    return `GM Esref Tek (2785): Initiative is everything—I’d rather be down a pawn with an attack than defend passively.`;
  }

  if (gm.id === 'gm-lionel-messi') {
    if (hasChallenge || hasOpening) {
      return 'Like a tight midfield triangle, I build quiet control in the center before slipping a decisive bishop pass through the defense.';
    }
    return `GM Lionel Messi (2745): Watch the squares behind your pawns—that’s where the cleanest combinations live.`;
  }

  if (gm.id === 'gm-cristiano-ronaldo') {
    if (hasChallenge || hasEndgame) {
      return '90th minute or move 60 endgame—same mindset: stay focused, convert every advantage, never settle for half a point!';
    }
    return `GM Cristiano Ronaldo (2720): Precision and discipline win championships. Let’s step onto the board!`;
  }

  return `GM ${gm.name}: Ready for a sharp game whenever you are—good luck!`;
}
