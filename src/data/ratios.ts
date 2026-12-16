export type RatioId = '4:5' | '5:4' | '9:16' | '16:9';

export interface AspectRatioConfig {
  id: RatioId;
  label: string;
  subtitle: string;
  /** Design canvas width in CSS px */
  width: number;
  /** Design canvas height in CSS px */
  height: number;
  /** Multiplier for high-res PNG/JPG export */
  exportScale: number;
  /** Resulting export pixel dimensions */
  exportWidth: number;
  exportHeight: number;
  /** Default auto column count */
  defaultColumns: 1 | 2 | 3;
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
    id: '4:5',
    label: '4:5',
    subtitle: 'Portrait Doc / IG',
    width: 1000,
    height: 1250,
    exportScale: 2.4,
    exportWidth: 2400,
    exportHeight: 3000,
    defaultColumns: 2,
    paddingX: 54,
    paddingY: 48,
    baseFontSize: 15.5,
    titleSize: 54,
  },
  {
    id: '5:4',
    label: '5:4',
    subtitle: 'Landscape Sheet',
    width: 1250,
    height: 1000,
    exportScale: 2.4,
    exportWidth: 3000,
    exportHeight: 2400,
    defaultColumns: 2,
    paddingX: 56,
    paddingY: 42,
    baseFontSize: 15,
    titleSize: 52,
  },
  {
    id: '9:16',
    label: '9:16',
    subtitle: 'Vertical / Reels',
    width: 900,
    height: 1600,
    exportScale: 2.4,
    exportWidth: 2160,
    exportHeight: 3840,
    defaultColumns: 1,
    paddingX: 50,
    paddingY: 56,
    baseFontSize: 16.5,
    titleSize: 50,
  },
  {
    id: '16:9',
    label: '16:9',
    subtitle: 'Widescreen / YouTube',
    width: 1600,
    height: 900,
    exportScale: 2.4,
    exportWidth: 3840,
    exportHeight: 2160,
    defaultColumns: 3,
    paddingX: 58,
    paddingY: 38,
    baseFontSize: 14.5,
    titleSize: 48,
  },
];

export const RATIO_MAP: Record<RatioId, AspectRatioConfig> = Object.fromEntries(
  ASPECT_RATIOS.map((r) => [r.id, r]),
) as Record<RatioId, AspectRatioConfig>;
