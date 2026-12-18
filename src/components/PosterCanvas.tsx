import React, { useLayoutEffect, useMemo, useRef, useState } from 'react';
import { AspectRatioConfig } from '../data/ratios';
import { PosterTemplate } from '../data/templates';
import logoMixImage from '../assets/logo-miximage.png';
import {
  LOCKED_BRAND_FOOTER,
  LOCKED_CONTACT_INFO,
} from '../data/sunoPresets';
import {
  distributeIntoColumns,
  LyricSection,
  parseSunoLyrics,
  parseSunoStyleTags,
  SectionBadgeType,
  TextSpan,
} from '../utils/parser';

export type ColumnMode = 'auto' | 1 | 2 | 3;
export type StyleDisplayMode = 'chips' | 'bar';
export type AlignMode = 'auto' | 'left' | 'center';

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
  posterRef?: React.RefObject<HTMLDivElement | null>;
  onOverflowChange?: (overflowing: boolean) => void;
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

function getApproxCharsPerLine(ratioId: AspectRatioConfig['id'], cols: 1 | 2 | 3): number {
  const table: Record<AspectRatioConfig['id'], Record<1 | 2 | 3, number>> = {
    '4:5': { 1: 60, 2: 32, 3: 22 },
    '5:4': { 1: 78, 2: 40, 3: 27 },
    '9:16': { 1: 50, 2: 26, 3: 18 },
    '16:9': { 1: 102, 2: 52, 3: 34 },
  };
  return table[ratioId][cols];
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
  posterRef,
  onOverflowChange,
}) => {
  const boardContainerRef = useRef<HTMLDivElement | null>(null);
  const boardInnerRef = useRef<HTMLDivElement | null>(null);
  const [fitScale, setFitScale] = useState(1);

  const sections = useMemo(() => parseSunoLyrics(lyrics), [lyrics]);
  const styleTags = useMemo(() => parseSunoStyleTags(sunoStyle), [sunoStyle]);

  const totalLineWeight = useMemo(
    () => sections.reduce((acc, s) => acc + s.weight, 0),
    [sections],
  );

  const effectiveColumns: 1 | 2 | 3 = useMemo(() => {
    if (columnMode !== 'auto') return columnMode;
    if (sections.length <= 1) return 1;
    if (ratio.id === '9:16') {
      return totalLineWeight > 46 && sections.length >= 4 ? 2 : 1;
    }
    if (ratio.id === '16:9') {
      return sections.length >= 3 ? 3 : 2;
    }
    if (ratio.id === '5:4') {
      return totalLineWeight > 58 && sections.length >= 5 ? 3 : 2;
    }
    // 4:5
    return sections.length >= 2 ? 2 : 1;
  }, [columnMode, ratio.id, sections.length, totalLineWeight]);

  const columns: LyricSection[][] = useMemo(() => {
    const cpl = getApproxCharsPerLine(ratio.id, effectiveColumns);
    return distributeIntoColumns(sections, effectiveColumns, cpl);
  }, [sections, effectiveColumns, ratio.id]);

  // Precompute continuous reading-order index for sections and lines (for terminal / HUD / editorial numbering)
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

  const effectiveAlign: 'left' | 'center' =
    alignMode === 'auto' ? template.defaultAlign : alignMode;

  // Accurate binary-search Auto-Fit so manualFontScale NEVER silently clips lyrics when autoFit is enabled
  useLayoutEffect(() => {
    const outer = boardContainerRef.current;
    const inner = boardInnerRef.current;
    if (!outer || !inner) return;

    let cancelled = false;
    const measureAndFit = () => {
      if (cancelled) return;
      if (!autoFit) {
        inner.style.setProperty('--fit-scale', String(manualFontScale));
        const overflows = outer.clientHeight > 40 && inner.scrollHeight > outer.clientHeight + 2;
        setFitScale(manualFontScale);
        onOverflowChange?.(overflows);
        return;
      }

      const availableH = outer.clientHeight;
      if (availableH <= 40) return;

      const maxScale = Math.max(0.5, manualFontScale);
      const minScale = 0.44;

      inner.style.setProperty('--fit-scale', maxScale.toFixed(3));
      if (inner.scrollHeight <= availableH) {
        setFitScale(Number(maxScale.toFixed(3)));
        onOverflowChange?.(false);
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
      const stillOver = inner.scrollHeight > availableH + 2;
      setFitScale(Number(best.toFixed(3)));
      onOverflowChange?.(stillOver);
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
  }, [
    autoFit,
    lyrics,
    sunoStyle,
    songTitle,
    ratio.id,
    template.id,
    template.layout,
    effectiveColumns,
    styleDisplayMode,
    effectiveAlign,
    showLineNumbers,
    manualFontScale,
    onOverflowChange,
  ]);

  const appliedScale = fitScale;
  const displayTitle = songTitle.trim() || 'UNTITLED TRACK';
  const pad2 = (n: number) => String(n).padStart(2, '0');
  const slug = (songTitle.trim() || 'untitled').toLowerCase().replace(/[^a-z0-9ก-๙]+/gi, '-').slice(0, 24);

  const cssVars = {
    width: `${ratio.width}px`,
    height: `${ratio.height}px`,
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
  } as React.CSSProperties;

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
            <img src={logoMixImage} alt="MIX IMAGE NATTANONT" className="poster-brand-logo" />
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
            <img src={logoMixImage} alt="MIX IMAGE NATTANONT" className="poster-brand-logo" />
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
            <img src={logoMixImage} alt="MIX IMAGE NATTANONT" className="poster-brand-logo" />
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
            <img src={logoMixImage} alt="MIX IMAGE NATTANONT" className="poster-brand-logo" />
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
            <img src={logoMixImage} alt="MIX IMAGE NATTANONT" className="poster-brand-logo" />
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
            <img src={logoMixImage} alt="MIX IMAGE NATTANONT" className="poster-brand-logo" />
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
            <img src={logoMixImage} alt="MIX IMAGE NATTANONT" className="poster-brand-logo" />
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
            <span className="poster-divider-glyph">{template.dividerGlyph}</span>
            <span className="poster-divider-line" />
          </div>
        </header>
      );
    }

    // Default: luxury
    return (
      <header className="poster-header hdr-luxury">
        <div className="poster-brand-row">
          <img src={logoMixImage} alt="MIX IMAGE NATTANONT" className="poster-brand-logo" />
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
          <span className="poster-divider-glyph">{template.dividerGlyph}</span>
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

  return (
    <div
      ref={posterRef}
      className={`poster-sheet layout-${template.layout} align-${effectiveAlign} pattern-${template.pattern} cardstyle-${template.cardStyle} ratio-${ratio.id.replace(':', 'x')} ${
        template.isLight ? 'theme-light' : 'theme-dark'
      } ${showLineNumbers ? 'has-linenums' : ''}`}
      style={cssVars}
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
              gridTemplateColumns: `repeat(${columns.length}, minmax(0, 1fr))`,
              ['--fit-scale' as string]: appliedScale,
            }}
          >
            {columns.map((colSections, colIdx) => (
              <div key={colIdx} className="poster-col">
                {colSections.map((sec) => {
                  const badge = getBadgeAccent(sec.badgeType, template);
                  const isFinal = sec.badgeType === 'final';
                  const isChorus = sec.badgeType === 'chorus';
                  let runningLine = lineStartMap[sec.id] ?? 1;

                  return (
                    <section
                      key={sec.id}
                      className={`poster-section ${isFinal ? 'is-final' : ''} ${
                        isChorus ? 'is-chorus' : ''
                      }`}
                      data-badge={sec.badgeType}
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
                        </span>
                        {sec.note && (
                          <span className="poster-sec-note">[{sec.note}]</span>
                        )}
                      </div>

                      {sec.lines.length > 0 && (
                        <div className="poster-sec-body">
                          {sec.lines.map((line, lIdx) => {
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
                })}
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
