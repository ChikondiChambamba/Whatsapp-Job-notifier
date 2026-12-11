import { extractTitle } from './title.js';

/**
 * Posts this similar (share of distinct words in common) with the same title
 * are treated as the same post shared again, e.g. one vacancy forwarded to
 * several channels. Measured on real job posts: reposts scored 0.79-0.93,
 * while different vacancies sharing a title (two councils hiring a "Town
 * Planning Officer") scored at most 0.58.
 */
export const REPOST_SIMILARITY = 0.7;
export const REPOST_WINDOW_MS = 7 * 24 * 60 * 60 * 1000;

/** A normalised title used to find earlier posts that might be the same one. */
export function repostKey(text: string): string | null {
  const key = extractTitle(text)
    .title.toLowerCase()
    .replace(/\([^)]*\)/g, ' ')
    .replace(/re-?advertised/g, ' ')
    .replace(/[^\p{L}\p{N}]+/gu, ' ')
    .trim();
  // Very short titles ("Vacancy", "Hi") would group unrelated posts.
  return key.length >= 6 ? key : null;
}

function wordSet(text: string): Set<string> {
  return new Set(text.toLowerCase().match(/\p{L}{3,}/gu) ?? []);
}

/** Share of distinct words two texts have in common (0 to 1). */
export function textSimilarity(a: string, b: string): number {
  const left = wordSet(a);
  const right = wordSet(b);
  let shared = 0;
  for (const word of left) {
    if (right.has(word)) {
      shared += 1;
    }
  }
  const union = left.size + right.size - shared;
  return union === 0 ? 0 : shared / union;
}

export function isRepost(text: string, earlierTexts: string[]): boolean {
  return earlierTexts.some((earlier) => textSimilarity(text, earlier) >= REPOST_SIMILARITY);
}
