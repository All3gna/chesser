/**
 * @license
 * SPDX-License-Identifier: Apache-2.0
 */

// Comprehensive offensive language blocklist for chess arena moderation
const OFFENSIVE_TERMS = [
  'nigger',
  'nigga',
  'faggot',
  'fag',
  'retard',
  'retarded',
  'bitch',
  'cunt',
  'whore',
  'slut',
  'bastard',
  'asshole',
  'motherfucker',
  'fuck',
  'fucking',
  'fucker',
  'shit',
  'shitty',
  'bullshit',
  'dick',
  'dickhead',
  'pussy',
  'cock',
  'cocksucker',
  'dumbass',
  'jackass',
  'idiot',
  'moron',
  'kill yourself',
  'kys',
  'die trash',
  'cheat trash',
  'hacker trash',
  'scumbag',
  'nazi',
  'hitler',
];

// Helper to normalize text against leetspeak substitutions
function normalizeForModeration(input: string): string {
  return input
    .toLowerCase()
    .replace(/[@4]/g, 'a')
    .replace(/[3]/g, 'e')
    .replace(/[1!|]/g, 'i')
    .replace(/[0]/g, 'o')
    .replace(/[$5]/g, 's')
    .replace(/[7+]/g, 't')
    .replace(/[\s_\-.]+/g, ' ')
    .trim();
}

export interface ModerationResult {
  isOffensive: boolean;
  cleanText: string;
  matchedTerms: string[];
}

/**
 * Checks and filters offensive language from chat text.
 * Replaces offensive terms with asterisk masks while keeping sentence structure intact.
 */
export function filterOffensiveLanguage(text: string): ModerationResult {
  if (!text || typeof text !== 'string') {
    return { isOffensive: false, cleanText: '', matchedTerms: [] };
  }

  const normalized = normalizeForModeration(text);
  const matchedTerms: string[] = [];
  let cleanText = text;

  for (const term of OFFENSIVE_TERMS) {
    // Regex matching word boundaries or embedded slur patterns
    const escaped = term.replace(/[.*+?^${}()|[\]\\]/g, '\\$&');
    const pattern = new RegExp(`\\b${escaped}\\b`, 'gi');

    if (pattern.test(cleanText) || normalized.includes(term)) {
      matchedTerms.push(term);
      cleanText = cleanText.replace(pattern, (match) => '*'.repeat(match.length));
    }
  }

  // Secondary pass for spaced-out slurs or repeated insults
  if (matchedTerms.length === 0) {
    for (const term of OFFENSIVE_TERMS) {
      if (normalized.includes(term)) {
        matchedTerms.push(term);
        // Mask closest matching substring
        const escaped = term.split('').join('\\s*');
        const broadPattern = new RegExp(escaped, 'gi');
        cleanText = cleanText.replace(broadPattern, '****');
      }
    }
  }

  return {
    isOffensive: matchedTerms.length > 0,
    cleanText,
    matchedTerms,
  };
}

/**
 * Returns true if text contains any blocked offensive words.
 */
export function containsOffensiveLanguage(text: string): boolean {
  return filterOffensiveLanguage(text).isOffensive;
}
