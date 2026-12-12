import { describe, expect, it } from 'vitest';
import { nextReview } from './review';

describe('nextReview', () => {
  const base = { review_count: 0, correct_count: 0, streak: 0, interval_days: 0 };
  it('grows interval when remembered', () => {
    const r1 = nextReview(base, true, new Date('2026-01-01T00:00:00Z'));
    expect(r1.interval_days).toBe(1);
    expect(r1.next_review_at).toBe('2026-01-02T00:00:00.000Z');
    const r2 = nextReview({ ...base, ...r1 }, true);
    expect(r2.interval_days).toBe(2);
    expect(r2.streak).toBe(2);
  });
  it('resets when forgotten', () => {
    const r = nextReview({ review_count: 3, correct_count: 3, streak: 3, interval_days: 8 }, false);
    expect(r.interval_days).toBe(0);
    expect(r.streak).toBe(0);
    expect(r.review_count).toBe(4);
  });
});
