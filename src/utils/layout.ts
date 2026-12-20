import { LyricLine, LyricSection, stripEmphasisMarkers } from './parser';

/**
 * One rendered lyric card. A section that is split across columns produces
 * several items pointing at consecutive line ranges of the same section.
 */
export interface LayoutItem {
  /** Index into the parsed section list */
  sec: number;
  /** [lineStart, lineEnd) range of section.lines rendered by this item */
  lineStart: number;
  lineEnd: number;
  /** True when this item continues a section that started in an earlier column */
  cont: boolean;
}

export type SplitMap = Record<number, number[]>;

export function wholeSectionItems(sections: LyricSection[]): LayoutItem[] {
  return sections.map((sec, si) => ({
    sec: si,
    lineStart: 0,
    lineEnd: sec.lines.length,
    cont: false,
  }));
}

export function expandSplits(
  sections: LyricSection[],
  splits: SplitMap,
): LayoutItem[] {
  const out: LayoutItem[] = [];
  sections.forEach((sec, si) => {
    const cuts = splits[si];
    if (!cuts || cuts.length === 0) {
      out.push({ sec: si, lineStart: 0, lineEnd: sec.lines.length, cont: false });
      return;
    }
    const bounds = [0, ...cuts, sec.lines.length];
    for (let k = 0; k < bounds.length - 1; k++) {
      out.push({
        sec: si,
        lineStart: bounds[k],
        lineEnd: bounds[k + 1],
        cont: k > 0,
      });
    }
  });
  return out;
}

/** Rough visible-character capacity of one lyric line (first guess before measuring). */
export function approxCharsPerLine(columnPx: number, fontPx: number): number {
  return Math.max(8, Math.floor(columnPx / (fontPx * 0.885)));
}

/** Visual weight guess for an item — only used to lay out the very first render. */
export function estimateItemWeight(
  sec: LyricSection,
  item: LayoutItem,
  charsPerLine: number,
): number {
  let w = 2.6 + (sec.note ? 0.65 : 0);
  for (let i = item.lineStart; i < item.lineEnd; i++) {
    const l = sec.lines[i];
    if (!l) continue;
    if (l.kind === 'gap') {
      w += 0.55;
    } else if (l.kind === 'direction') {
      w += 0.9;
    } else {
      const visible = stripEmphasisMarkers(l.raw ?? '').length;
      w += Math.max(1, Math.ceil(visible / charsPerLine)) * 1.08;
    }
  }
  return w;
}

/**
 * Cuts (index of the first item in each column; first is always 0) that minimise
 * the tallest column, breaking ties by the most even distribution.
 * Items keep their reading order.
 */
export function partitionMinimax(weights: number[], cols: number, gap = 0): number[] {
  const n = weights.length;
  if (n === 0) return [0];
  const c = Math.max(1, Math.min(n, Math.trunc(cols) || 1));
  if (c === 1) return [0];

  const prefix = [0];
  for (const w of weights) prefix.push(prefix[prefix.length - 1] + w);
  const colHeight = (i: number, j: number) =>
    prefix[j] - prefix[i] + gap * Math.max(0, j - i - 1);

  const INF = Number.POSITIVE_INFINITY;
  const bestMax: number[][] = Array.from({ length: c + 1 }, () => new Array(n + 1).fill(INF));
  const bestSq: number[][] = Array.from({ length: c + 1 }, () => new Array(n + 1).fill(INF));
  const from: number[][] = Array.from({ length: c + 1 }, () => new Array(n + 1).fill(-1));
  bestMax[0][0] = 0;
  bestSq[0][0] = 0;

  for (let k = 1; k <= c; k++) {
    // leave at least one item for each of the remaining columns
    for (let i = k; i <= n - (c - k); i++) {
      for (let j = k - 1; j < i; j++) {
        if (bestMax[k - 1][j] === INF) continue;
        const h = colHeight(j, i);
        const tallest = Math.max(bestMax[k - 1][j], h);
        const sq = bestSq[k - 1][j] + h * h;
        const curMax = bestMax[k][i];
        if (tallest < curMax - 1e-9 || (Math.abs(tallest - curMax) <= 1e-9 && sq < bestSq[k][i])) {
          bestMax[k][i] = tallest;
          bestSq[k][i] = sq;
          from[k][i] = j;
        }
      }
    }
  }

  const cuts: number[] = [];
  let i = n;
  for (let k = c; k >= 1; k--) {
    cuts.push(i);
    i = from[k][i];
  }
  return cuts.reverse();
}

export function itemsToColumns(items: LayoutItem[], cuts: number[]): LayoutItem[][] {
  if (items.length === 0) return [[]];
  const starts = [0, ...cuts.filter((x) => x > 0 && x < items.length)].sort((a, b) => a - b);
  const cols: LayoutItem[][] = [];
  for (let k = 0; k < starts.length; k++) {
    cols.push(items.slice(starts[k], starts[k + 1] ?? items.length));
  }
  return cols;
}

export function sameCuts(a: number[], b: number[]): boolean {
  return a.length === b.length && a.every((v, i) => v === b[i]);
}

export interface SplitPlanInput {
  /** Top offset of every line inside the section body, with the body height appended last */
  pos: number[];
  /** Card padding-top plus badge row */
  headH: number;
  /** Card padding-bottom */
  tailH: number;
  sectionH: number;
  targetH: number;
  lines: LyricLine[];
  maxParts?: number;
}

/** Estimated rendered height of the item covering lines [a, b) of a measured section. */
export function chunkHeight(pos: number[], headH: number, tailH: number, a: number, b: number): number {
  return headH + (pos[b] - pos[a]) + tailH;
}

/**
 * Chooses where to break an over-tall section so its parts each fit a column
 * share. Cuts are placed after a stanza gap when the section has any.
 * Returns line indexes at which a continuation card should start.
 */
export function planSplitPoints(input: SplitPlanInput): number[] {
  const { pos, headH, tailH, sectionH, targetH, lines } = input;
  const maxParts = input.maxParts ?? 3;
  const len = lines.length;
  if (len < 4 || targetH <= 0 || pos.length < len + 1) return [];
  const parts = Math.max(2, Math.min(maxParts, Math.ceil(sectionH / targetH)));
  if (parts < 2) return [];

  let candidates: number[] = [];
  for (let j = 1; j < len; j++) {
    if (lines[j].kind === 'lyric' && lines[j - 1].kind === 'gap') candidates.push(j);
  }
  if (candidates.length === 0) {
    for (let j = 1; j < len; j++) if (lines[j].kind === 'lyric') candidates.push(j);
  }
  if (candidates.length === 0) return [];

  const bounds = [0];
  for (let t = 1; t < parts; t++) {
    const ideal = (pos[len] * t) / parts;
    let best = -1;
    let bestDist = Number.POSITIVE_INFINITY;
    for (const j of candidates) {
      // keep at least two lines in every part
      if (j <= bounds[bounds.length - 1] + 1) continue;
      const dist = Math.abs(pos[j] - ideal);
      if (dist < bestDist) {
        bestDist = dist;
        best = j;
      }
    }
    if (best < 0) break;
    bounds.push(best);
  }
  if (bounds.length < 2) return [];
  bounds.push(len);

  // a split that leaves a sliver of a card looks worse than a tall column
  for (let k = 0; k < bounds.length - 1; k++) {
    const h = chunkHeight(pos, headH, tailH, bounds[k], bounds[k + 1]);
    if (h < sectionH * 0.2) return [];
  }
  return bounds.slice(1, -1);
}
