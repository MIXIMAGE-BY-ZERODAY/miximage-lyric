export type Orientation = 'portrait' | 'landscape';
export type RatioId = '3:4' | '4:3';

export interface AspectRatioConfig {
  id: RatioId;
  label: string;
  subtitle: string;
  orientation: Orientation;
  /** Base canvas size in CSS px — the sheet never gets smaller than this */
  width: number;
  height: number;
  /** Lyric column width at font scale 1 (how much wider the sheet gets per extra column) */
  columnWidth: number;
  columnGap: number;
  /** Column count auto layout starts from (when the song has enough sections) and its hard cap */
  startColumns: 1 | 2 | 3;
  maxColumns: number;
  /**
   * Elastic stretch budget along the sheet's main axis (portrait: height / width,
   * landscape: width / height). Once the content exceeds it, auto layout adds a column.
   */
  maxStretch: number;
  /** Preferred multiplier for high-res PNG/JPG export (lowered automatically for very long sheets) */
  exportScale: number;
  exportWidth: number;
  exportHeight: number;
  /** Outer padding in CSS px */
  paddingX: number;
  paddingY: number;
  /** Base lyric font size in px */
  baseFontSize: number;
  /** Title font size in px */
  titleSize: number;
}

export const ASPECT_RATIOS: AspectRatioConfig[] = [
  {
    id: '3:4',
    label: '3:4',
    subtitle: 'แนวตั้ง · ยืดได้ทั้ง 2 ทาง',
    orientation: 'portrait',
    width: 1000,
    height: 1333,
    columnWidth: 438,
    columnGap: 16,
    startColumns: 2,
    maxColumns: 6,
    maxStretch: 1.85,
    exportScale: 2.4,
    exportWidth: 2400,
    exportHeight: 3200,
    paddingX: 54,
    paddingY: 48,
    baseFontSize: 15.5,
    titleSize: 54,
  },
  {
    id: '4:3',
    label: '4:3',
    subtitle: 'แนวนอน · ยืดได้ทั้ง 2 ทาง',
    orientation: 'landscape',
    width: 1333,
    height: 1000,
    columnWidth: 396,
    columnGap: 16,
    startColumns: 3,
    maxColumns: 6,
    maxStretch: 1.9,
    exportScale: 2.4,
    exportWidth: 3200,
    exportHeight: 2400,
    paddingX: 56,
    paddingY: 42,
    baseFontSize: 15,
    titleSize: 52,
  },
];

export const RATIO_MAP: Record<RatioId, AspectRatioConfig> = Object.fromEntries(
  ASPECT_RATIOS.map((r) => [r.id, r]),
) as Record<RatioId, AspectRatioConfig>;

/** Sheet width for a given column count: never narrower than the base canvas. */
export function canvasWidthFor(ratio: AspectRatioConfig, cols: number): number {
  const n = Math.max(1, Math.floor(cols));
  const content =
    ratio.paddingX * 2 + ratio.columnWidth * n + ratio.columnGap * Math.max(0, n - 1);
  return Math.max(ratio.width, Math.round(content));
}

/** Width of one lyric column (CSS px) for a sheet of the given width. */
export function columnWidthFor(ratio: AspectRatioConfig, cols: number, sheetWidth: number): number {
  const n = Math.max(1, Math.floor(cols));
  return (sheetWidth - ratio.paddingX * 2 - ratio.columnGap * Math.max(0, n - 1)) / n;
}
