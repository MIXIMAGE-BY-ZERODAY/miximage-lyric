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

export interface PosterCanvasProps {
  songTitle: string;
  docDate: string;
  sunoStyle: string;
  lyrics: string;
  template: PosterTemplate;
  ratio: AspectRatioConfig;
  columnMode: ColumnMode;
  styleDisplayMode: StyleDisplayMode;
  autoFit: boolean;
  manualFontScale: number;
  posterRef?: React.RefObject<HTMLDivElement | null>;
}

function getBadgeAccent(
  badgeType: SectionBadgeType,
  template: PosterTemplate,
): { color: string; bg: string; border: string } {
  const { accent1, accent2, accent3, isLight } = {
    ...template.colors,
    isLight: template.isLight,
  };
  switch (badgeType) {
    case 'chorus':
      return {
        color: accent1,
        bg: isLight ? `${accent1}14` : `${accent1}1f`,
        border: `${accent1}75`,
      };
    case 'pre':
      return {
        color: accent2,
        bg: isLight ? `${accent2}14` : `${accent2}1c`,
        border: `${accent2}66`,
      };
    case 'bridge':
    case 'drop':
      return {
        color: accent3,
        bg: isLight ? `${accent3}14` : `${accent3}1c`,
        border: `${accent3}66`,
      };
    case 'final':
      return {
        color: accent1,
        bg: isLight ? `${accent1}18` : `${accent1}28`,
        border: accent1,
      };
    case 'intro':
    case 'solo':
      return {
        color: accent2,
        bg: isLight ? `${accent2}12` : `${accent2}18`,
        border: `${accent2}55`,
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

export const PosterCanvas: React.FC<PosterCanvasProps> = ({
  songTitle,
  docDate,
  sunoStyle,
  lyrics,
  template,
  ratio,
  columnMode,
  styleDisplayMode,
  autoFit,
  manualFontScale,
  posterRef,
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

  const columns: LyricSection[][] = useMemo(
    () => distributeIntoColumns(sections, effectiveColumns),
    [sections, effectiveColumns],
  );

  // Auto-fit lyrics cleanly inside fixed aspect ratio board
  useLayoutEffect(() => {
    if (!autoFit) {
      setFitScale(1);
      return;
    }
    const outer = boardContainerRef.current;
    const inner = boardInnerRef.current;
    if (!outer || !inner) return;

    // Reset to measure natural height at scale 1
    inner.style.setProperty('--fit-scale', '1');
    const availableH = outer.clientHeight;
    const naturalH = inner.scrollHeight;

    if (availableH > 40 && naturalH > availableH) {
      // Iterative step-down so text reflow + tighter card spacing fit cleanly
      let scale = Math.max(0.56, Math.min(1, (availableH / naturalH) * 0.96));
      inner.style.setProperty('--fit-scale', scale.toFixed(3));
      // One refinement pass after reflow
      const afterH = inner.scrollHeight;
      if (afterH > availableH) {
        scale = Math.max(0.52, scale * (availableH / afterH) * 0.96);
      }
      setFitScale(Number(scale.toFixed(3)));
    } else {
      setFitScale(1);
    }
  }, [
    autoFit,
    lyrics,
    sunoStyle,
    songTitle,
    ratio.id,
    template.id,
    effectiveColumns,
    styleDisplayMode,
    manualFontScale,
  ]);

  const appliedScale = autoFit ? fitScale * manualFontScale : manualFontScale;
  const displayTitle = songTitle.trim() || 'UNTITLED TRACK';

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

  return (
    <div
      ref={posterRef}
      className={`poster-sheet pattern-${template.pattern} cardstyle-${template.cardStyle} ratio-${ratio.id.replace(':', 'x')} ${
        template.isLight ? 'theme-light' : 'theme-dark'
      }`}
      style={cssVars}
    >
      {/* Decorative Background Layer */}
      <div className="poster-deco" aria-hidden="true" />
      <div className="poster-frame-overlay" aria-hidden="true" />

      {/* Inner Content Flex Column */}
      <div className="poster-content">
        {/* TOP HEADER */}
        <header className="poster-header">
          <div className="poster-brand-row">
            <img
              src={logoMixImage}
              alt="MIX IMAGE NATTANONT"
              className="poster-brand-logo"
            />
            <span className="poster-doc-meta">{docDate}</span>
          </div>

          <h1
            className="poster-title"
            style={{ textTransform: template.titleTransform }}
          >
            {displayTitle}
          </h1>

          {/* SUNO STYLE DISPLAY (NO BPM / NO GENRE) */}
          {sunoStyle.trim() && (
            <div className="poster-suno-wrap">
              {styleDisplayMode === 'chips' ? (
                <div className="poster-suno-chips">
                  <span className="poster-suno-label">SUNO STYLE</span>
                  {styleTags.map((tag, i) => (
                    <span key={i} className="poster-chip">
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
          )}

          {/* DIVIDER */}
          <div className="poster-divider" aria-hidden="true">
            <span className="poster-divider-line" />
            <span className="poster-divider-glyph">
              {template.dividerGlyph}
            </span>
            <span className="poster-divider-line" />
          </div>
        </header>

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
                          style={{
                            color: badge.color,
                            backgroundColor: badge.bg,
                            borderColor: badge.border,
                          }}
                        >
                          [ {sec.header.toUpperCase()} ]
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
                            return (
                              <div key={lIdx} className="lyric-line">
                                {renderSpans(line.spans)}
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
          <div className="poster-footer-brand">{LOCKED_BRAND_FOOTER}</div>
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
