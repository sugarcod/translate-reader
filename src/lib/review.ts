import type { VocabularyItem } from './types';

export type ReviewRating = 1 | 2 | 3 | 4; // 1=Again, 2=Hard, 3=Good, 4=Easy

/** Improved spaced-repetition step with quality ratings. */
export function nextReview(
  item: Pick<VocabularyItem, 'review_count' | 'correct_count' | 'streak' | 'interval_days'>,
  rating: ReviewRating | boolean,
  now = new Date(),
) {
  const isBoolean = typeof rating === 'boolean';
  const quality: ReviewRating = isBoolean ? (rating ? 3 : 1) : rating;

  const streak = quality >= 3 ? item.streak + 1 : 0;
  let interval = item.interval_days;

  if (quality === 1) {
    // Again: reset to short interval
    interval = 0;
  } else if (quality === 2) {
    // Hard: small increase or keep
    interval = Math.max(1, Math.round(interval * 1.2));
  } else if (quality === 3) {
    // Good: double (classic)
    interval = interval <= 0 ? 1 : Math.min(interval * 2, 180);
  } else {
    // Easy: bigger jump
    interval = interval <= 0 ? 2 : Math.min(Math.round(interval * 2.5), 365);
  }

  const minutes = quality === 1 ? 10 : interval * 24 * 60;
  const next = new Date(now.getTime() + minutes * 60000);

  return {
    review_count: item.review_count + 1,
    correct_count: item.correct_count + (quality >= 3 ? 1 : 0),
    streak,
    interval_days: interval,
    last_reviewed_at: now.toISOString(),
    next_review_at: next.toISOString(),
  };
}

/** Generate a cloze sentence by blanking the word (case-insensitive, whole word). */
export function makeCloze(sentence: string, word: string): string {
  if (!sentence || !word) return sentence;
  const re = new RegExp('\\b' + word.replace(/[.*+?^${}()|[\]\\]/g, '\\$&') + '\\b', 'i');
  return sentence.replace(re, '______');
}

/** Pick distractors from other vocabulary items. */
export function pickDistractors(
  correct: string,
  pool: VocabularyItem[],
  count = 3,
): string[] {
  const others = pool
    .map((i) => i.translations[0] || i.word)
    .filter((t) => t && t !== correct);
  const unique = [...new Set(others)];
  // simple shuffle
  for (let i = unique.length - 1; i > 0; i--) {
    const j = Math.floor(Math.random() * (i + 1));
    [unique[i], unique[j]] = [unique[j], unique[i]];
  }
  return unique.slice(0, count);
}
