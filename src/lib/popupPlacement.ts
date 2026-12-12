export interface AnchorRect {
  left: number;
  top: number;
  right: number;
  bottom: number;
  width: number;
  height: number;
}
export type Placement = 'above' | 'below';

export interface PlacementResult {
  top: number;
  left: number;
  placement: Placement;
}

export const POPUP_MARGIN = 12;

export function toAnchorRect(r: { left: number; top: number; right: number; bottom: number; width: number; height: number }): AnchorRect {
  return { left: r.left, top: r.top, right: r.right, bottom: r.bottom, width: r.width, height: r.height };
}

/**
 * Pure, synchronous popup placement: decides above/below ONCE from the free viewport space
 * (unless `preferred` pins it), then clamps the popup inside the viewport with a safe margin.
 * The popup box is expected to touch the anchor (any visual gap lives inside it as transparent padding,
 * which doubles as the hover bridge between word and popup).
 */
export function computePopupPlacement(
  anchor: AnchorRect,
  size: { width: number; height: number },
  viewport: { width: number; height: number },
  opts: { margin?: number; preferred?: Placement } = {},
): PlacementResult {
  const margin = opts.margin ?? POPUP_MARGIN;
  const spaceAbove = anchor.top - margin;
  const spaceBelow = viewport.height - anchor.bottom - margin;
  const placement: Placement =
    opts.preferred ?? (size.height <= spaceAbove ? 'above' : size.height <= spaceBelow ? 'below' : spaceAbove >= spaceBelow ? 'above' : 'below');
  const rawTop = placement === 'above' ? anchor.top - size.height : anchor.bottom;
  const maxTop = Math.max(margin, viewport.height - margin - size.height);
  const top = Math.min(Math.max(rawTop, margin), maxTop);
  const rawLeft = anchor.left + anchor.width / 2 - size.width / 2;
  const maxLeft = Math.max(margin, viewport.width - margin - size.width);
  const left = Math.min(Math.max(rawLeft, margin), maxLeft);
  return { top, left, placement };
}
