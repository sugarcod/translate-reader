import { describe, expect, it } from 'vitest';
import { computePopupPlacement, type AnchorRect } from './popupPlacement';

const anchor = (left: number, top: number, w = 60, h = 24): AnchorRect => ({ left, top, right: left + w, bottom: top + h, width: w, height: h });
const vp = { width: 1000, height: 800 };
const size = { width: 280, height: 120 };

describe('computePopupPlacement', () => {
  it('goes above when there is room, touching the anchor', () => {
    const p = computePopupPlacement(anchor(400, 400), size, vp);
    expect(p.placement).toBe('above');
    expect(p.top).toBe(400 - 120);
    expect(p.left).toBe(400 + 30 - 140);
  });
  it('goes below near the top of the viewport', () => {
    const p = computePopupPlacement(anchor(400, 60), size, vp);
    expect(p.placement).toBe('below');
    expect(p.top).toBe(84);
  });
  it('clamps horizontally with a 12px margin', () => {
    expect(computePopupPlacement(anchor(0, 400), size, vp).left).toBe(12);
    expect(computePopupPlacement(anchor(980, 400, 20), size, vp).left).toBe(1000 - 12 - 280);
  });
  it('keeps a pinned placement when the content grows later', () => {
    const p = computePopupPlacement(anchor(400, 200), { width: 280, height: 190 }, vp, { preferred: 'above' });
    expect(p.placement).toBe('above');
    expect(p.top).toBe(12); // clamped, never negative
  });
  it('picks the roomier side when neither fits and never leaves the viewport', () => {
    const p = computePopupPlacement(anchor(10, 300), { width: 280, height: 700 }, vp);
    expect(p.top).toBeGreaterThanOrEqual(12);
    expect(p.top + 700).toBeLessThanOrEqual(800 - 12 + 0.001);
  });
});
