import React, { useCallback, useLayoutEffect, useMemo, useRef, useState } from 'react';
import { AspectRatioConfig, canvasWidthFor, columnWidthFor } from '../data/ratios';
import { PosterTemplate } from '../data/templates';
import logoMixImage from '../assets/logo-miximage.png';
import {
  LOCKED_BRAND_FOOTER,
  LOCKED_CONTACT_INFO,
} from '../data/sunoPresets';
import {
  LyricLine,
  LyricSection,
  parseSunoLyrics,
  parseSunoStyleTags,
  SectionBadgeType,
  TextSpan,
} from '../utils/parser';
import {
  approxCharsPerLine,
  chunkHeight,
  estimateItemWeight,
  expandSplits,
  LayoutItem,
  itemsToColumns,
  partitionMinimax,
  planSplitPoints,
  sameCuts,
  SplitMap,
  wholeSectionItems,
} from '../utils/layout';

export type ColumnMode = 'auto' | 1 | 2 | 3 | 4;
export type StyleDisplayMode = 'chips' | 'bar';
export type AlignMode = 'auto' | 'left' | 'center';

/** How much taller than a fair column share a section must be before it is split. */
const SPLIT_TRIGGER = 1.2;

export interface LayoutReport {
  mode: 'elastic' | 'fixed';
  cols: number;
  /** Font scale actually in use */
  scale: number;
  /** True only in fixed-frame mode when lyrics are clipped by the frame */
  overflowing: boolean;
  hiddenLines: number;
  hiddenPx: number;
  splitSections: number;
}

export interface PosterCanvasProps {
  songTitle: string;
  docDate: string;
  sunoStyle: string;
  lyrics: string;
  template: PosterTemplate;
  ratio: AspectRatioConfig;
  columnMode: ColumnMode;
  styleDisplayMode: StyleDisplayMode;
  alignMode: AlignMode;
  showLineNumbers: boolean;
  autoFit: boolean;
  manualFontScale: number;
  /** Stretch the sheet to fit the lyrics instead of shrinking them into a locked frame */
  elastic: boolean;
  /** Let a very tall section continue in the next column */
  splitLongSections: boolean;
  /** Optional custom logo data URL (falls back to built-in logo) */
  customLogo?: string | null;
  /** Logo size multiplier in percent (40 - 220) */
  logoScale?: number;
  /** Logo opacity in percent (10 - 100) */
  logoOpacity?: number;
  posterRef?: React.RefObject<HTMLDivElement | null>;
  /** Layout size of the sheet in CSS px. Callers must pass a stable callback. */
  onSizeChange?: (width: number, height: number) => void;
  /** Callers must pass a stable callback. */
  onLayoutChange?: (report: LayoutReport) => void;
}

function getBadgeAccent(
  badgeType: SectionBadgeType,
  template: PosterTemplate,
): { color: string; bg: string; border: string } {
  const { accent1, accent2, accent3 } = template.colors;
  const isLight = template.isLight;
  switch (badgeType) {
    case 'chorus':
      return {
        color: accent1,
        bg: isLight ? `${accent1}14` : `${accent1}22`,
        border: `${accent1}80`,
      };
    case 'pre':
      return {
        color: accent2,
        bg: isLight ? `${accent2}14` : `${accent2}1e`,
        border: `${accent2}70`,
      };
    case 'bridge':
    case 'drop':
      return {
        color: accent3,
        bg: isLight ? `${accent3}14` : `${accent3}1e`,
        border: `${accent3}70`,
      };
    case 'final':
      return {
        color: accent1,
        bg: isLight ? `${accent1}1a` : `${accent1}2c`,
        border: accent1,
      };
    case 'intro':
    case 'solo':
      return {
        color: accent2,
        bg: isLight ? `${accent2}12` : `${accent2}1a`,
        border: `${accent2}60`,
      };
    default:
      return {
        color: accent3,
        bg: 'transparent',
        border: template.colors.cardBorder,
      };
  }
}

function renderSpans(spans: TextSpan[] | undefined) {
  if (!spans) return null;
  return spans.map((span, idx) => {
    if (span.type === 'accent1') {
      return (
        <span key={idx} className="lyric-a1">
          {span.text}
        </span>
      );
    }
    if (span.type === 'accent2') {
      return (
        <span key={idx} className="lyric-a2">
          {span.text}
        </span>
      );
    }
    if (span.type === 'both') {
      return (
        <span key={idx} className="lyric-a-both">
          {span.text}
        </span>
      );
    }
    return <React.Fragment key={idx}>{span.text}</React.Fragment>;
  });
}

/** Column count for the locked-frame mode (the lyrics get shrunk into it afterwards). */
function heuristicColumns(
  sections: LyricSection[],
  totalLineWeight: number,
  orientation: AspectRatioConfig['orientation'],
  columnMode: ColumnMode,
): number {
  if (columnMode !== 'auto') return columnMode;
  if (sections.length <= 1) return 1;
  if (orientation === 'portrait') return 2;
  return totalLineWeight > 46 && sections.length >= 3 ? 3 : 2;
}

function readRowGap(col: HTMLElement): number {
  const cs = getComputedStyle(col);
  const v = parseFloat(cs.rowGap || cs.gap || '');
  return Number.isFinite(v) ? v : 0;
}

/** Line offsets inside a whole, unsplit section card. */
function measureSection(el: HTMLElement, lineCount: number) {
  const body = el.querySelector<HTMLElement>('.poster-sec-body');
  if (!body || body.children.length !== lineCount) return null;
  const base = body.offsetTop;
  const pos: number[] = [];
  for (let j = 0; j < lineCount; j++) {
    pos.push((body.children[j] as HTMLElement).offsetTop - base);
  }
  pos.push(body.offsetHeight);
  return {
    pos,
    headH: base,
    tailH: el.offsetHeight - base - body.offsetHeight,
  };
}

function countClippedLines(wrap: HTMLElement): number {
  const bottom = wrap.getBoundingClientRect().bottom;
  let n = 0;
  wrap.querySelectorAll<HTMLElement>('.lyric-line').forEach((el) => {
    if (el.getBoundingClientRect().bottom > bottom + 0.5) n += 1;
  });
  return n;
}

function countLyricLines(lines: LyricLine[], before: number): number {
  let n = 0;
  for (let i = 0; i < before && i < lines.length; i++) {
    if (lines[i].kind === 'lyric') n += 1;
  }
  return n;
}

export const PosterCanvas: React.FC<PosterCanvasProps> = ({
  songTitle,
  docDate,
  sunoStyle,
  lyrics,
  template,
  ratio,
  columnMode,
  styleDisplayMode,
  alignMode,
  showLineNumbers,
  autoFit,
  manualFontScale,
  elastic,
  splitLongSections,
  customLogo = null,
  logoScale = 100,
  logoOpacity = 100,
  posterRef,
  onSizeChange,
  onLayoutChange,
}) => {
  const sheetRef = useRef<HTMLDivElement | null>(null);
  const boardContainerRef = useRef<HTMLDivElement | null>(null);
  const boardInnerRef = useRef<HTMLDivElement | null>(null);

  // Shrink-to-fit scale, only meaningful in locked-frame mode
  const [fitScale, setFitScale] = useState(manualFontScale);
  // Elastic auto layout state
  const [autoCols, setAutoCols] = useState<number>(ratio.startColumns);
  const [cuts, setCuts] = useState<number[] | null>(null);
  const [splits, setSplits] = useState<SplitMap>({});
  const [splitPass, setSplitPass] = useState(false);

  const sections = useMemo(() => parseSunoLyrics(lyrics), [lyrics]);
  const styleTags = useMemo(() => parseSunoStyleTags(sunoStyle), [sunoStyle]);

  const totalLineWeight = useMemo(
    () => sections.reduce((acc, s) => acc + s.weight, 0),
    [sections],
  );

  // Re-plan whenever a webfont finishes loading (metrics change line wrapping)
  const [fontTick, setFontTick] = useState(0);
  useLayoutEffect(() => {
    if (!document.fonts) return;
    let alive = true;
    const bump = () => {
      if (alive) setFontTick((t) => t + 1);
    };
    document.fonts.ready.then(bump).catch(() => {});
    document.fonts.addEventListener('loadingdone', bump);
    return () => {
      alive = false;
      document.fonts.removeEventListener('loadingdone', bump);
    };
  }, []);

  const effectiveAlign: 'left' | 'center' =
    alignMode === 'auto' ? template.defaultAlign : alignMode;

  const startCols = useMemo(() => {
    if (columnMode !== 'auto') return columnMode;
    if (sections.length <= 1) return 1;
    if (ratio.orientation === 'landscape' && sections.length < 3) return 2;
    return ratio.startColumns;
  }, [columnMode, sections.length, ratio.orientation, ratio.startColumns]);

  // Any change to these invalidates the measured layout entirely
  const planKey = useMemo(
    () => Symbol('plan'),
    [
      lyrics,
      sunoStyle,
      songTitle,
      ratio,
      template,
      columnMode,
      styleDisplayMode,
      effectiveAlign,
      showLineNumbers,
      manualFontScale,
      elastic,
      splitLongSections,
      customLogo,
      logoScale,
      fontTick,
    ],
  );

  // Restart from a clean slate before the change is committed to the DOM
  const [prevPlanKey, setPrevPlanKey] = useState<symbol>(planKey);
  if (prevPlanKey !== planKey) {
    setPrevPlanKey(planKey);
    setAutoCols(startCols);
    setCuts(null);
    setSplits({});
    setSplitPass(false);
  }

  const effectiveCols = columnMode === 'auto' ? autoCols : columnMode;
  const fixedCols = heuristicColumns(
    sections,
    totalLineWeight,
    ratio.orientation,
    columnMode,
  );
  const targetCols = elastic ? effectiveCols : fixedCols;

  const flatItems = useMemo(
    () => (cuts === null ? wholeSectionItems(sections) : expandSplits(sections, splits)),
    [sections, cuts, splits],
  );

  const columnsPlan = useMemo<LayoutItem[][]>(() => {
    if (flatItems.length === 0) return [[]];
    if (cuts !== null) return itemsToColumns(flatItems, cuts);
    // First paint, before anything is measured: best guess from line lengths
    const sheetW = canvasWidthFor(ratio, Math.min(targetCols, flatItems.length));
    const colPx = columnWidthFor(ratio, targetCols, sheetW);
    const cpl = approxCharsPerLine(colPx, ratio.baseFontSize * manualFontScale);
    const weights = flatItems.map((it) =>
      estimateItemWeight(sections[it.sec], it, cpl),
    );
    return itemsToColumns(
      flatItems,
      partitionMinimax(weights, targetCols, ratio.columnGap * manualFontScale),
    );
  }, [flatItems, cuts, sections, targetCols, ratio, manualFontScale]);

  const shownCols = Math.max(1, columnsPlan.length);
  const canvasWidth = elastic ? canvasWidthFor(ratio, shownCols) : ratio.width;
  const appliedScale = elastic ? manualFontScale : fitScale;

  const setSheetRef = useCallback(
    (node: HTMLDivElement | null) => {
      sheetRef.current = node;
      if (posterRef) {
        posterRef.current = node;
      }
    },
    [posterRef],
  );

  // Publish the real sheet border-box size (layout px, unaffected by preview transform)
  useLayoutEffect(() => {
    const sheet = sheetRef.current;
    if (!sheet) return;
    if (!elastic) {
      onSizeChange?.(ratio.width, ratio.height);
      return;
    }
    const publish = () => {
      const w = sheet.offsetWidth;
      const h = sheet.offsetHeight;
      if (w > 0 && h > 0) {
        onSizeChange?.(w, h);
      }
    };
    publish();
    const ro = new ResizeObserver(publish);
    ro.observe(sheet, { box: 'border-box' });
    return () => ro.disconnect();
  }, [elastic, ratio.width, ratio.height, canvasWidth, onSizeChange]);

  useLayoutEffect(() => {
    const sheet = sheetRef.current;
    const outer = boardContainerRef.current;
    const inner = boardInnerRef.current;
    if (!sheet || !outer || !inner) return;

    /* ---------------- locked frame: shrink the lyrics into a fixed sheet ---------------- */
    if (!elastic) {
      let cancelled = false;
      const measureAndFit = () => {
        if (cancelled || !sheetRef.current || !boardContainerRef.current) return;
        const wrap = boardContainerRef.current;
        const report = (
          scale: number,
          overflowing: boolean,
          hiddenLines: number,
          hiddenPx: number,
        ) => {
          sheetRef.current!.dataset.overflow = overflowing ? 'true' : 'false';
          onLayoutChange?.({
            mode: 'fixed',
            cols: shownCols,
            scale,
            overflowing,
            hiddenLines,
            hiddenPx,
            splitSections: 0,
          });
        };

        if (!autoFit) {
          inner.style.setProperty('--fit-scale', String(manualFontScale));
          const overflows =
            wrap.clientHeight > 40 && inner.scrollHeight > wrap.clientHeight + 2;
          setFitScale(manualFontScale);
          report(
            manualFontScale,
            overflows,
            overflows ? countClippedLines(wrap) : 0,
            overflows ? inner.scrollHeight - wrap.clientHeight : 0,
          );
          return;
        }

        const availableH = wrap.clientHeight;
        if (availableH <= 40) return;

        const maxScale = Math.max(0.5, manualFontScale);
        const minScale = 0.44;

        inner.style.setProperty('--fit-scale', maxScale.toFixed(3));
        if (inner.scrollHeight <= availableH) {
          setFitScale(Number(maxScale.toFixed(3)));
          report(Number(maxScale.toFixed(3)), false, 0, 0);
          return;
        }

        // Binary search for largest scale that fits inside availableH
        let lo = minScale;
        let hi = maxScale;
        let best = minScale;
        for (let step = 0; step < 8; step++) {
          const mid = (lo + hi) / 2;
          inner.style.setProperty('--fit-scale', mid.toFixed(3));
          if (inner.scrollHeight <= availableH) {
            best = mid;
            lo = mid;
          } else {
            hi = mid;
          }
        }
        inner.style.setProperty('--fit-scale', best.toFixed(3));
        const hiddenPx = Math.max(0, inner.scrollHeight - availableH);
        setFitScale(Number(best.toFixed(3)));
        report(
          Number(best.toFixed(3)),
          hiddenPx > 2,
          hiddenPx > 2 ? countClippedLines(wrap) : 0,
          hiddenPx,
        );
      };

      measureAndFit();

      // Re-fit once Google Fonts finish loading (prevents post-load clipping)
      if (document.fonts && document.fonts.ready) {
        document.fonts.ready.then(measureAndFit).catch(() => {});
      }

      const ro = new ResizeObserver(measureAndFit);
      ro.observe(outer);
      return () => {
        cancelled = true;
        ro.disconnect();
      };
    }

    /* ---------------- elastic: the sheet grows to fit the lyrics ---------------- */
    const colEls = Array.from(inner.children) as HTMLElement[];
    const itemEls = Array.from(
      inner.querySelectorAll<HTMLElement>(':scope > .poster-col > .poster-section'),
    );
    if (colEls.length === 0) return;
    if (itemEls.length !== flatItems.length) return;

    const settle = () => {
      sheet.dataset.overflow = 'false';
      onSizeChange?.(sheet.offsetWidth, sheet.offsetHeight);
      onLayoutChange?.({
        mode: 'elastic',
        cols: shownCols,
        scale: manualFontScale,
        overflowing: false,
        hiddenLines: 0,
        hiddenPx: 0,
        splitSections: Object.keys(splits).length,
      });
    };

    // (1) Balance on real heights — whole sections first
    if (cuts === null) {
      if (itemEls.length === 0) {
        settle();
        return;
      }
      setCuts(
        partitionMinimax(
          itemEls.map((el) => el.offsetHeight),
          targetCols,
          readRowGap(colEls[0]),
        ),
      );
      return;
    }

    // (2) Bidirectional stretch budget: expand both axes smoothly so long songs stay balanced
    if (
      columnMode === 'auto' &&
      autoCols < ratio.maxColumns &&
      itemEls.length > shownCols
    ) {
      const W = sheet.offsetWidth;
      const H = sheet.offsetHeight;
      const nextW = canvasWidthFor(ratio, autoCols + 1);
      // Compare aspect drift on both axes: add a column when vertical growth pushes beyond maxStretch
      const shouldAddCol =
        ratio.orientation === 'portrait'
          ? H > ratio.maxStretch * W + 1
          : H > ratio.height + 1 && nextW <= ratio.maxStretch * Math.max(H, ratio.height) + 1;
      if (shouldAddCol) {
        setAutoCols(autoCols + 1);
        setCuts(null);
        setSplits({});
        setSplitPass(false);
        return;
      }
    }

    // (3) Split sections that are much taller than a fair column share
    if (!splitPass) {
      let nextSplits: SplitMap = {};
      let nextCuts = cuts;
      if (splitLongSections && targetCols > 1 && itemEls.length > 0) {
        const gap = readRowGap(colEls[0]);
        const fullH = new Array<number>(sections.length).fill(0);
        itemEls.forEach((el, i) => {
          fullH[flatItems[i].sec] += el.offsetHeight;
        });
        const total =
          fullH.reduce((s, h) => s + h, 0) + gap * Math.max(0, sections.length - 1);
        const targetH = total / targetCols;
        const chunkHeights: number[] = [];
        itemEls.forEach((el, i) => {
          const it = flatItems[i];
          const sec = sections[it.sec];
          const isWhole = it.lineStart === 0 && it.lineEnd === sec.lines.length;
          if (
            !isWhole ||
            fullH[it.sec] <= targetH * SPLIT_TRIGGER ||
            sec.lines.length < 4
          ) {
            chunkHeights.push(el.offsetHeight);
            return;
          }
          const m = measureSection(el, sec.lines.length);
          if (!m) {
            chunkHeights.push(el.offsetHeight);
            return;
          }
          const cut = planSplitPoints({
            pos: m.pos,
            headH: m.headH,
            tailH: m.tailH,
            sectionH: el.offsetHeight,
            targetH,
            lines: sec.lines,
          });
          if (cut.length === 0) {
            chunkHeights.push(el.offsetHeight);
            return;
          }
          nextSplits[it.sec] = cut;
          const bounds = [0, ...cut, sec.lines.length];
          for (let k = 0; k < bounds.length - 1; k++) {
            chunkHeights.push(
              chunkHeight(m.pos, m.headH, m.tailH, bounds[k], bounds[k + 1]),
            );
          }
        });
        if (Object.keys(nextSplits).length > 0) {
          nextCuts = partitionMinimax(chunkHeights, targetCols, gap);
        }
      }
      if (Object.keys(nextSplits).length > 0) setSplits(nextSplits);
      if (!sameCuts(nextCuts, cuts)) setCuts(nextCuts);
      setSplitPass(true);
      return;
    }

    // (4) Verify with real item heights; the estimate may be off by a line or two
    const nextCuts = partitionMinimax(
      itemEls.map((el) => el.offsetHeight),
      targetCols,
      readRowGap(colEls[0]),
    );
    if (!sameCuts(nextCuts, cuts)) {
      setCuts(nextCuts);
      return;
    }

    // (5) Settled
    settle();
  }, [
    planKey,
    elastic,
    autoFit,
    columnMode,
    targetCols,
    autoCols,
    shownCols,
    cuts,
    splits,
    splitPass,
    flatItems,
    sections,
    splitLongSections,
    ratio,
    manualFontScale,
    onSizeChange,
    onLayoutChange,
  ]);

  const displayTitle = songTitle.trim() || 'UNTITLED TRACK';
  const pad2 = (n: number) => String(n).padStart(2, '0');
  const slug = (songTitle.trim() || 'untitled').toLowerCase().replace(/[^a-z0-9ก-๙]+/gi, '-').slice(0, 24);

  const cssVars = {
    width: canvasWidth,
    height: elastic ? 'auto' : ratio.height,
    minHeight: elastic ? ratio.height : undefined,
    padding: `${ratio.paddingY}px ${ratio.paddingX}px`,
    '--p-bg': template.colors.bg,
    '--p-bg2': template.colors.bgSecondary,
    '--p-card-bg': template.colors.cardBg,
    '--p-card-border': template.colors.cardBorder,
    '--p-header-bg': template.colors.headerBg,
    '--p-title': template.colors.title,
    '--p-title-glow': template.colors.titleGlow,
    '--p-text': template.colors.text,
    '--p-muted': template.colors.muted,
    '--p-a1': template.colors.accent1,
    '--p-a2': template.colors.accent2,
    '--p-a3': template.colors.accent3,
    '--p-chip-bg': template.colors.chipBg,
    '--p-chip-border': template.colors.chipBorder,
    '--p-chip-text': template.colors.chipText,
    '--p-final-border': template.colors.finalBorder,
    '--p-final-bg': template.colors.finalBg,
    '--p-radius': template.cardRadius,
    '--p-font-title': template.fonts.title,
    '--p-font-body': template.fonts.body,
    '--p-font-mono': template.fonts.mono,
    '--p-base-size': `${ratio.baseFontSize}px`,
    '--p-title-size': `${ratio.titleSize}px`,
    '--p-title-spacing': template.titleLetterSpacing,
    '--fit-scale': appliedScale,
    '--logo-scale': logoScale / 100,
    '--logo-opacity': Math.max(0.1, Math.min(1, logoOpacity / 100)),
  } as React.CSSProperties;

  const activeLogoSrc = customLogo || logoMixImage;
  const renderLogo = () => (
    <img src={activeLogoSrc} alt="Brand Logo" className="poster-brand-logo" />
  );

  const renderSunoStyle = () => {
    if (!sunoStyle.trim()) return null;
    return (
      <div className="poster-suno-wrap">
        {styleDisplayMode === 'chips' ? (
          <div className="poster-suno-chips">
            <span className="poster-suno-label">SUNO STYLE</span>
            {styleTags.map((tag, i) => (
              <span key={`${tag}-${i}`} className="poster-chip">
                {tag}
              </span>
            ))}
          </div>
        ) : (
          <div className="poster-suno-bar">
            <span className="poster-suno-label">SUNO STYLE ▸</span>
            <span className="poster-suno-prompt-text">
              {sunoStyle.trim()}
            </span>
          </div>
        )}
      </div>
    );
  };

  /* ---------- DISTINCT HEADER ARCHETYPE PER LAYOUT ---------- */
  const renderHeader = () => {
    const titleEl = (
      <h1
        className="poster-title"
        style={{ textTransform: template.titleTransform }}
      >
        {displayTitle}
      </h1>
    );

    if (template.layout === 'terminal') {
      return (
        <header className="poster-header hdr-terminal">
          <div className="term-bar">
            <div className="term-dots" aria-hidden="true">
              <span />
              <span />
              <span />
            </div>
            <span className="term-path">
              {template.pattern === 'cinema-slate'
                ? `SLATE://MV-DOC/${slug}.txt`
                : `FILE://LYRICS/${slug}.md`}
            </span>
            <span className="poster-doc-meta">{docDate}</span>
          </div>
          <div className="term-main">
            {renderLogo()}
            <div className="term-title-block">
              <span className="term-eyebrow">
                {template.pattern === 'cinema-slate'
                  ? 'SCENE 01 · TAKE 01 · PRODUCTION SHEET'
                  : 'SPECIFICATION SHEET · SUNO LYRICS'}
              </span>
              {titleEl}
            </div>
          </div>
          {renderSunoStyle()}
        </header>
      );
    }

    if (template.layout === 'editorial') {
      return (
        <header className="poster-header hdr-editorial">
          <div className="ed-top">
            {renderLogo()}
            <span className="ed-issue">LYRIC EDITION · {docDate}</span>
          </div>
          <div className="ed-title-wrap">
            <span className="ed-bar" aria-hidden="true" />
            <div className="ed-title-col">
              <span className="ed-kicker">OFFICIAL LYRICS &amp; SUNO PROMPT</span>
              {titleEl}
            </div>
          </div>
          {renderSunoStyle()}
        </header>
      );
    }

    if (template.layout === 'poster') {
      return (
        <header className="poster-header hdr-poster">
          <div className="poster-brand-row">
            {renderLogo()}
            <span className="zine-stamp">★ ISSUE {docDate}</span>
          </div>
          <div className="zine-banner">{titleEl}</div>
          {renderSunoStyle()}
        </header>
      );
    }

    if (template.layout === 'liner') {
      return (
        <header className="poster-header hdr-liner">
          <div className="liner-meta-row">
            <span>SIDE A · TRACK 01</span>
            <span className="liner-glyph" aria-hidden="true">{template.dividerGlyph}</span>
            <span>{docDate}</span>
          </div>
          <div className="liner-brand-center">
            {renderLogo()}
          </div>
          {titleEl}
          {renderSunoStyle()}
          <div className="liner-double-rule" aria-hidden="true" />
        </header>
      );
    }

    if (template.layout === 'cassette') {
      return (
        <header className="poster-header hdr-cassette">
          <div className="tape-pill-bar">
            <span className="tape-side">
              <span className="tape-reel" aria-hidden="true" /> A-SIDE ▸
            </span>
            {renderLogo()}
            <span className="poster-doc-meta">{docDate}</span>
          </div>
          {titleEl}
          {renderSunoStyle()}
        </header>
      );
    }

    if (template.layout === 'metal') {
      return (
        <header className="poster-header hdr-metal">
          <div className="metal-plaque-bar">
            {renderLogo()}
            <span className="metal-spec-id">NO. {template.number} // {docDate}</span>
          </div>
          <div className="metal-engraved-well">
            {titleEl}
            {renderSunoStyle()}
          </div>
        </header>
      );
    }

    if (template.layout === 'hud') {
      return (
        <header className="poster-header hdr-hud">
          <div className="poster-brand-row">
            {renderLogo()}
            <span className="hud-status">
              <i className="hud-dot" aria-hidden="true" /> REC · {docDate}
            </span>
          </div>
          <div className="hud-title-row">
            <span className="hud-index">01</span>
            {titleEl}
          </div>
          {renderSunoStyle()}
          <div className="poster-divider" aria-hidden="true">
            <span className="poster-divider-line" />
          </div>
        </header>
      );
    }

    // Default: luxury
    return (
      <header className="poster-header hdr-luxury">
        <div className="poster-brand-row">
          {renderLogo()}
          <span className="poster-doc-meta">{docDate}</span>
        </div>
        <div className="lux-ornament-top" aria-hidden="true">
          <span />
          <i>{template.dividerGlyph}</i>
          <span />
        </div>
        {titleEl}
        {renderSunoStyle()}
        <div className="poster-divider" aria-hidden="true">
          <span className="poster-divider-line" />
        </div>
      </header>
    );
  };

  const formatSectionBadge = (sec: LyricSection) => {
    const idx = pad2(sectionIndexMap[sec.id] ?? 1);
    const upper = sec.header.toUpperCase();
    switch (template.layout) {
      case 'hud':
        return `${idx} // ${upper}`;
      case 'terminal':
        return `> ${idx}_${upper}`;
      case 'metal':
        return `SEC ${idx} · ${upper}`;
      case 'poster':
        return `#${idx} ${upper}`;
      case 'editorial':
        return `${idx}. ${upper}`;
      case 'liner':
        return `— ${upper} —`;
      case 'cassette':
        return `● ${upper}`;
      default:
        return `[ ${upper} ]`;
    }
  };

  // Continuous reading-order numbering for sections and lines (terminal / HUD / editorial numbering)
  const { sectionIndexMap, lineStartMap } = useMemo(() => {
    const sMap: Record<string, number> = {};
    const lMap: Record<string, number> = {};
    let lCount = 1;
    sections.forEach((sec, idx) => {
      sMap[sec.id] = idx + 1;
      lMap[sec.id] = lCount;
      for (const ln of sec.lines) {
        if (ln.kind === 'lyric') lCount += 1;
      }
    });
    return { sectionIndexMap: sMap, lineStartMap: lMap };
  }, [sections]);

  const renderItem = (item: LayoutItem) => {
    const sec = sections[item.sec];
    const badge = getBadgeAccent(sec.badgeType, template);
    const isFinal = sec.badgeType === 'final';
    const isChorus = sec.badgeType === 'chorus';
    const lines = sec.lines.slice(item.lineStart, item.lineEnd);
    let runningLine = (lineStartMap[sec.id] ?? 1) + countLyricLines(sec.lines, item.lineStart);

    return (
      <section
        key={`${item.sec}-${item.lineStart}`}
        className={`poster-section ${isFinal ? 'is-final' : ''} ${
          isChorus ? 'is-chorus' : ''
        } ${item.cont ? 'is-cont' : ''}`}
        data-badge={sec.badgeType}
        data-sec={item.sec}
        data-ls={item.lineStart}
      >
        <div className="poster-sec-head">
          <span
            className="poster-sec-badge"
            style={
              template.layout === 'poster' && isChorus
                ? {
                    color: template.colors.bg,
                    backgroundColor: template.colors.accent1,
                    borderColor: template.colors.accent1,
                  }
                : {
                    color: badge.color,
                    backgroundColor: badge.bg,
                    borderColor: badge.border,
                  }
            }
          >
            {formatSectionBadge(sec)}
            {item.cont && <span className="poster-sec-cont"> ▸ ต่อ</span>}
          </span>
          {sec.note && (
            <span className="poster-sec-note">[{sec.note}]</span>
          )}
        </div>

        {lines.length > 0 && (
          <div className="poster-sec-body">
            {lines.map((line, lIdx) => {
              if (line.kind === 'gap') {
                return <div key={lIdx} className="lyric-gap" />;
              }
              if (line.kind === 'direction') {
                return (
                  <div key={lIdx} className="lyric-dir">
                    [{line.raw}]
                  </div>
                );
              }
              const ln = runningLine++;
              return (
                <div key={lIdx} className="lyric-line">
                  {showLineNumbers && (
                    <span className="lyric-ln" aria-hidden="true">
                      {pad2(ln)}
                    </span>
                  )}
                  <span className="lyric-text">
                    {renderSpans(line.spans)}
                  </span>
                </div>
              );
            })}
          </div>
        )}
      </section>
    );
  };

  return (
    <div
      ref={setSheetRef}
      className={`poster-sheet mode-${elastic ? 'elastic' : 'fixed'} layout-${template.layout} align-${effectiveAlign} pattern-${template.pattern} cardstyle-${template.cardStyle} ratio-${ratio.orientation} ${
        template.isLight ? 'theme-light' : 'theme-dark'
      } ${showLineNumbers ? 'has-linenums' : ''}`}
      style={cssVars}
      data-cols={shownCols}
      data-splits={Object.keys(splits).length}
    >
      {/* Decorative Background Layer */}
      <div className="poster-deco" aria-hidden="true" />
      <div className="poster-frame-overlay" aria-hidden="true" />

      {/* Inner Content Flex Column */}
      <div className="poster-content">
        {renderHeader()}

        {/* LYRICS MULTI-COLUMN BOARD */}
        <main className="poster-board-wrap" ref={boardContainerRef}>
          <div
            ref={boardInnerRef}
            className="poster-board"
            style={{
              gridTemplateColumns: `repeat(${shownCols}, minmax(0, 1fr))`,
              ['--fit-scale' as string]: appliedScale,
            }}
          >
            {columnsPlan.map((items, colIdx) => (
              <div key={colIdx} className="poster-col">
                {items.map(renderItem)}
              </div>
            ))}
          </div>
        </main>

        {/* LOCKED FOOTER WITH CONTACT INFO */}
        <footer className="poster-footer">
          <div className="poster-footer-brand">
            {template.layout === 'terminal' ? 'EOF // ' : ''}
            {LOCKED_BRAND_FOOTER}
          </div>
          <div className="poster-footer-contact">
            <div className="poster-contact-line">
              <span>
                <strong>ที่อยู่:</strong> {LOCKED_CONTACT_INFO.address}
              </span>
              <span className="contact-sep">·</span>
              <span>
                <strong>โทร:</strong> {LOCKED_CONTACT_INFO.phone}
              </span>
            </div>
            <div className="poster-contact-line">
              <span>
                <strong>Line:</strong> {LOCKED_CONTACT_INFO.line}
              </span>
              <span className="contact-sep">·</span>
              <span>
                <strong>FB:</strong> {LOCKED_CONTACT_INFO.facebook}
              </span>
              <span className="contact-sep">·</span>
              <span>
                <strong>Tiktok:</strong> {LOCKED_CONTACT_INFO.tiktok}
              </span>
              <span className="contact-sep">·</span>
              <span>
                <strong>Youtube:</strong> {LOCKED_CONTACT_INFO.youtube}
              </span>
              <span className="contact-sep">·</span>
              <span className="poster-contact-web">
                <strong>Web:</strong> {LOCKED_CONTACT_INFO.web}
              </span>
            </div>
          </div>
        </footer>
      </div>
    </div>
  );
};
