import type { VocabularyItem } from './types';

/** Simple spaced-repetition step: "Помню" doubles the interval, "Повторить" resets it. */
export function nextReview(item: Pick<VocabularyItem, 'review_count' | 'correct_count' | 'streak' | 'interval_days'>, remembered: boolean, now = new Date()) {
  const streak = remembered ? item.streak + 1 : 0;
  const interval = remembered ? (item.interval_days <= 0 ? 1 : Math.min(item.interval_days * 2, 120)) : 0;
  const next = new Date(now.getTime() + (remembered ? interval * 86400000 : 10 * 60000));
  return {
    review_count: item.review_count + 1,
    correct_count: item.correct_count + (remembered ? 1 : 0),
    streak,
    interval_days: interval,
    last_reviewed_at: now.toISOString(),
    next_review_at: next.toISOString(),
  };
}
