import React, { useMemo, useRef, useState } from 'react';
import {
  AlignCenter,
  AlignLeft,
  AlertTriangle,
  Check,
  Columns,
  Copy,
  Download,
  Eye,
  FileText,
  Hash,
  ImagePlus,
  Lock,
  Minus,
  Plus,
  RotateCcw,
  Sparkles,
  Trash2,
  Wand2,
} from 'lucide-react';
import logoMixImage from '../assets/logo-miximage.png';
import { ASPECT_RATIOS, RatioId } from '../data/ratios';
import {
  LOCKED_BRAND_HEADER,
  QUICK_SECTION_TAGS,
  SUNO_STYLE_PRESETS,
} from '../data/sunoPresets';
import {
  PosterTemplate,
  TEMPLATE_CATEGORIES,
  TemplateCategory,
  TEMPLATES,
} from '../data/templates';
import {
  computeLyricStats,
  parseSunoLyrics,
  stripEmphasisMarkers,
} from '../utils/parser';
import { copyToClipboard, exportLyricsTextFile } from '../utils/exporter';
import { AlignMode, ColumnMode, LayoutReport, StyleDisplayMode } from './PosterCanvas';

interface ExportSizeInfo {
  width: number;
  height: number;
  scale: number;
  preferred: number;
}

interface SidebarProps {
  songTitle: string;
  onSongTitleChange: (v: string) => void;
  docDate: string;
  onDocDateChange: (v: string) => void;
  sunoStyle: string;
  onSunoStyleChange: (v: string) => void;
  lyrics: string;
  onLyricsChange: (v: string) => void;
  ratioId: RatioId;
  onRatioChange: (r: RatioId) => void;
  templateId: string;
  onTemplateChange: (id: string) => void;
  columnMode: ColumnMode;
  onColumnModeChange: (m: ColumnMode) => void;
  styleDisplayMode: StyleDisplayMode;
  onStyleDisplayModeChange: (m: StyleDisplayMode) => void;
  alignMode: AlignMode;
  onAlignModeChange: (m: AlignMode) => void;
  showLineNumbers: boolean;
  onShowLineNumbersChange: (v: boolean) => void;
  autoFit: boolean;
  onAutoFitChange: (v: boolean) => void;
  manualFontScale: number;
  onManualFontScaleChange: (v: number) => void;
  elastic: boolean;
  onElasticChange: (v: boolean) => void;
  splitLongSections: boolean;
  onSplitLongSectionsChange: (v: boolean) => void;
  customLogo: string | null;
  onCustomLogoChange: (dataUrl: string | null) => void;
  logoScale: number;
  onLogoScaleChange: (v: number) => void;
  logoOpacity: number;
  onLogoOpacityChange: (v: number) => void;
  layoutReport: LayoutReport | null;
  canvasSize: { width: number; height: number };
  exportSize: ExportSizeInfo;
  onExport: (format: 'png' | 'jpg') => void;
  exportingFormat: 'png' | 'jpg' | null;
  onOpenFullscreen: () => void;
  onResetDefault: () => void;
  onNotify: (msg: string) => void;
}

export const Sidebar: React.FC<SidebarProps> = ({
  songTitle,
  onSongTitleChange,
  docDate,
  onDocDateChange,
  sunoStyle,
  onSunoStyleChange,
  lyrics,
  onLyricsChange,
  ratioId,
  onRatioChange,
  templateId,
  onTemplateChange,
  columnMode,
  onColumnModeChange,
  styleDisplayMode,
  onStyleDisplayModeChange,
  alignMode,
  onAlignModeChange,
  showLineNumbers,
  onShowLineNumbersChange,
  autoFit,
  onAutoFitChange,
  manualFontScale,
  onManualFontScaleChange,
  elastic,
  onElasticChange,
  splitLongSections,
  onSplitLongSectionsChange,
  customLogo,
  onCustomLogoChange,
  logoScale,
  onLogoScaleChange,
  logoOpacity,
  onLogoOpacityChange,
  layoutReport,
  canvasSize,
  exportSize,
  onExport,
  exportingFormat,
  onOpenFullscreen,
  onResetDefault,
  onNotify,
}) => {
  const [category, setCategory] = useState<TemplateCategory>('all');
  const [copiedField, setCopiedField] = useState<'style' | 'lyrics' | 'clean' | null>(null);
  const lyricsTextareaRef = useRef<HTMLTextAreaElement | null>(null);
  const logoInputRef = useRef<HTMLInputElement | null>(null);

  const activeRatio = useMemo(
    () => ASPECT_RATIOS.find((r) => r.id === ratioId) ?? ASPECT_RATIOS[0],
    [ratioId],
  );

  const activeTemplate = useMemo(
    () => TEMPLATES.find((t) => t.id === templateId) ?? TEMPLATES[0],
    [templateId],
  );

  const lyricStats = useMemo(
    () => computeLyricStats(parseSunoLyrics(lyrics)),
    [lyrics],
  );

  const filteredTemplates = useMemo(() => {
    if (category === 'all') return TEMPLATES;
    return TEMPLATES.filter((t) => t.category === category);
  }, [category]);

  const handleCopy = async (field: 'style' | 'lyrics' | 'clean', text: string) => {
    const ok = await copyToClipboard(text);
    if (!ok) {
      onNotify('ไม่สามารถคัดลอกได้ กรุณาเลือกข้อความแล้วกด Ctrl+C');
      return;
    }
    setCopiedField(field);
    onNotify(
      field === 'style'
        ? 'คัดลอก Suno Style แล้ว พร้อมวางใน Suno!'
        : field === 'clean'
          ? 'คัดลอกเนื้อร้องสะอาด (ลบ * แล้ว) พร้อมวางใน Suno!'
          : 'คัดลอกเนื้อเพลง (พร้อมหัวข้อ []) แล้ว!',
    );
    window.setTimeout(() => setCopiedField(null), 1800);
  };

  const insertSectionTag = (tag: string) => {
    const el = lyricsTextareaRef.current;
    if (!el) {
      onLyricsChange(`${lyrics.trimEnd()}\n\n${tag}\n`);
      return;
    }
    const start = el.selectionStart ?? lyrics.length;
    const end = el.selectionEnd ?? lyrics.length;
    const before = lyrics.slice(0, start);
    const after = lyrics.slice(end);
    const needsLeadingNewline = before.length > 0 && !before.endsWith('\n');
    const insertion = `${needsLeadingNewline ? '\n\n' : ''}${tag}\n`;
    onLyricsChange(`${before}${insertion}${after}`);

    const scrollTop = el.scrollTop;
    requestAnimationFrame(() => {
      el.focus();
      const cursor = start + insertion.length;
      el.setSelectionRange(cursor, cursor);
      el.scrollTop = scrollTop;
    });
  };

  const wrapSelection = (marker: '*' | '**') => {
    const el = lyricsTextareaRef.current;
    if (!el) return;
    const start = el.selectionStart ?? 0;
    const end = el.selectionEnd ?? 0;
    const selected = lyrics.slice(start, end) || 'คำที่ต้องการเน้น';
    const before = lyrics.slice(0, start);
    const after = lyrics.slice(end);
    const wrapped = `${marker}${selected}${marker}`;
    onLyricsChange(`${before}${wrapped}${after}`);
    const scrollTop = el.scrollTop;
    requestAnimationFrame(() => {
      el.focus();
      el.setSelectionRange(start + marker.length, start + marker.length + selected.length);
      el.scrollTop = scrollTop;
    });
  };

  const handleExportTxt = () => {
    const file = exportLyricsTextFile(songTitle, docDate, sunoStyle, lyrics);
    onNotify(`✓ ดาวน์โหลดไฟล์ข้อความ ${file} แล้ว`);
  };

  const handleLogoFileChange = (e: React.ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    e.target.value = '';
    if (!file) return;
    if (!file.type.startsWith('image/')) {
      onNotify('กรุณาเลือกไฟล์รูปภาพ (PNG, JPG, WebP, SVG)');
      return;
    }
    if (file.size > 4 * 1024 * 1024) {
      onNotify('ไฟล์โลโก้ใหญ่เกิน 4 MB กรุณาย่อขนาดก่อนอัปโหลด');
      return;
    }
    const reader = new FileReader();
    reader.onload = () => {
      if (typeof reader.result === 'string') {
        onCustomLogoChange(reader.result);
        onNotify(`✓ อัปโหลดโลโก้ "${file.name}" แล้ว`);
      }
    };
    reader.onerror = () => {
      onNotify('ไม่สามารถอ่านไฟล์โลโก้ได้');
    };
    reader.readAsDataURL(file);
  };

  return (
    <aside className="sidebar">
      {/* TOP STUDIO HEADER */}
      <div className="sb-header">
        <div className="sb-title-row">
          <div>
            <div className="sb-logo">
              <Sparkles size={16} className="sb-logo-icon" />
              <span>LYRIC DOC STUDIO</span>
              <span className="sb-ver">v2.5</span>
            </div>
            <div className="sb-locked-brand" title="ล็อคหัวกระดาษถาวรตามคำสั่ง">
              <Lock size={11} />
              <span>{LOCKED_BRAND_HEADER}</span>
            </div>
          </div>
          <button
            type="button"
            className="sb-icon-btn"
            onClick={onResetDefault}
            title="รีเซ็ตตัวอย่างเริ่มต้น"
          >
            <RotateCcw size={14} />
          </button>
        </div>
      </div>

      {/* SCROLLABLE FORM AREA */}
      <div className="sb-scroll">
        {/* 1. ASPECT RATIO SELECTOR */}
        <div className="sb-group">
          <div className="sb-label-row">
            <label className="sb-label">ทรงเอกสารตั้งต้น (ยืดอัตโนมัติ)</label>
            <span className="sb-hint-pill">
              {exportSize.width}×{exportSize.height} px
            </span>
          </div>
          <div className="ratio-grid ratio-grid-2">
            {ASPECT_RATIOS.map((r) => {
              const isActive = r.id === ratioId;
              const boxW = r.orientation === 'landscape' ? 24 : 16;
              const boxH = r.orientation === 'landscape' ? 18 : 22;
              return (
                <button
                  key={r.id}
                  type="button"
                  className={`ratio-btn ${isActive ? 'active' : ''}`}
                  onClick={() => onRatioChange(r.id)}
                >
                  <span className="ratio-icon" style={{ width: boxW, height: boxH }} />
                  <span className="ratio-name">{r.label}</span>
                  <span className="ratio-sub">{r.subtitle}</span>
                </button>
              );
            })}
          </div>
        </div>

        {/* 1.5 BRAND LOGO UPLOAD, SIZE & OPACITY */}
        <div className="sb-group">
          <div className="sb-label-row">
            <label className="sb-label">โลโก้ซ้ายบน (Logo)</label>
            <span className="sb-hint-pill">
              {customLogo ? 'โลโก้กำหนดเอง' : 'โลโก้เริ่มต้น'}
            </span>
          </div>
          <div className="logo-ctrl-card">
            <div className="logo-ctrl-top">
              <div className="logo-thumb-box" title="ตัวอย่างโลโก้">
                <img
                  src={customLogo || logoMixImage}
                  alt="Logo preview"
                  style={{ opacity: logoOpacity / 100 }}
                />
              </div>
              <div className="logo-upload-actions">
                <input
                  ref={logoInputRef}
                  type="file"
                  accept="image/png,image/jpeg,image/webp,image/svg+xml"
                  onChange={handleLogoFileChange}
                  hidden
                />
                <button
                  type="button"
                  className="sb-mini-btn logo-upload-btn"
                  onClick={() => logoInputRef.current?.click()}
                >
                  <ImagePlus size={13} />
                  <span>อัปโหลดโลโก้ใหม่</span>
                </button>
                {customLogo && (
                  <button
                    type="button"
                    className="sb-mini-btn logo-reset-btn"
                    onClick={() => {
                      onCustomLogoChange(null);
                      onNotify('คืนค่าโลโก้เริ่มต้นแล้ว');
                    }}
                    title="กลับไปใช้โลโก้เริ่มต้น"
                  >
                    <Trash2 size={12} />
                    <span>ใช้โลโก้เดิม</span>
                  </button>
                )}
              </div>
            </div>

            <div className="logo-steppers-grid">
              <div className="logo-stepper-row">
                <span className="logo-stepper-label">ขนาด</span>
                <div className="stepper-ctrl">
                  <button
                    type="button"
                    className="stepper-btn"
                    disabled={logoScale <= 40}
                    onClick={() => onLogoScaleChange(logoScale - 10)}
                    aria-label="ลดขนาดโลโก้"
                    title="ลดขนาด -10%"
                  >
                    <Minus size={13} />
                  </button>
                  <span className="stepper-val">{logoScale}%</span>
                  <button
                    type="button"
                    className="stepper-btn"
                    disabled={logoScale >= 220}
                    onClick={() => onLogoScaleChange(logoScale + 10)}
                    aria-label="เพิ่มขนาดโลโก้"
                    title="เพิ่มขนาด +10%"
                  >
                    <Plus size={13} />
                  </button>
                </div>
              </div>

              <div className="logo-stepper-row">
                <span className="logo-stepper-label">โปร่งใส</span>
                <div className="stepper-ctrl">
                  <button
                    type="button"
                    className="stepper-btn"
                    disabled={logoOpacity <= 10}
                    onClick={() => onLogoOpacityChange(logoOpacity - 5)}
                    aria-label="ลดความทึบโลโก้"
                    title="ลดความทึบ -5%"
                  >
                    <Minus size={13} />
                  </button>
                  <span className="stepper-val">{logoOpacity}%</span>
                  <button
                    type="button"
                    className="stepper-btn"
                    disabled={logoOpacity >= 100}
                    onClick={() => onLogoOpacityChange(logoOpacity + 5)}
                    aria-label="เพิ่มความทึบโลโก้"
                    title="เพิ่มความทึบ +5%"
                  >
                    <Plus size={13} />
                  </button>
                </div>
              </div>
            </div>
          </div>
        </div>

        {/* 2. SONG TITLE & DATE */}
        <div className="sb-title-date-grid">
          <div className="sb-group">
            <label className="sb-label" htmlFor="songTitleInput">
              ชื่อเพลง (Song Title)
            </label>
            <input
              id="songTitleInput"
              type="text"
              className="sb-input"
              value={songTitle}
              onChange={(e) => onSongTitleChange(e.target.value)}
              placeholder="เช่น DIGITAL REVOLUTION"
            />
          </div>

          <div className="sb-group">
            <label className="sb-label" htmlFor="docDateInput">
              วันที่ (Date)
            </label>
            <input
              id="docDateInput"
              type="date"
              className="sb-input sb-date-input"
              value={docDate}
              onChange={(e) => onDocDateChange(e.target.value)}
            />
          </div>
        </div>

        {/* 3. SUNO STYLE PROMPT */}
        <div className="sb-group">
          <div className="sb-label-row">
            <label className="sb-label" htmlFor="sunoStyleInput">
              <Wand2 size={13} style={{ display: 'inline', marginRight: 5 }} />
              Suno Style Prompt
            </label>
            <div className="sb-inline-tools">
              <span className="sb-char-count">{sunoStyle.length} chars</span>
              <button
                type="button"
                className="sb-mini-btn"
                onClick={() => handleCopy('style', sunoStyle)}
              >
                {copiedField === 'style' ? <Check size={12} /> : <Copy size={12} />}
                <span>คัดลอก</span>
              </button>
            </div>
          </div>

          <textarea
            id="sunoStyleInput"
            className="sb-textarea sb-textarea-sm"
            rows={3}
            value={sunoStyle}
            onChange={(e) => onSunoStyleChange(e.target.value)}
            placeholder="ใส่ Style Prompt ที่ใช้กับ Suno คั่นด้วยเครื่องหมายจุลภาค (,)"
          />

          <div className="sb-subrow">
            <div className="suno-presets">
              {SUNO_STYLE_PRESETS.map((preset) => (
                <button
                  key={preset.label}
                  type="button"
                  className="preset-chip"
                  onClick={() => onSunoStyleChange(preset.prompt)}
                  title={preset.prompt}
                >
                  + {preset.label}
                </button>
              ))}
            </div>
          </div>

          <div className="sb-segment-row">
            <span className="sb-micro-label">แสดงผล Style บนเอกสาร:</span>
            <div className="sb-segment">
              <button
                type="button"
                className={styleDisplayMode === 'chips' ? 'active' : ''}
                onClick={() => onStyleDisplayModeChange('chips')}
              >
                แท็ก Chips
              </button>
              <button
                type="button"
                className={styleDisplayMode === 'bar' ? 'active' : ''}
                onClick={() => onStyleDisplayModeChange('bar')}
              >
                แถบ Prompt
              </button>
            </div>
          </div>
        </div>

        {/* 4. LYRICS EDITOR */}
        <div className="sb-group">
          <div className="sb-label-row">
            <label className="sb-label" htmlFor="lyricsInput">
              เนื้อเพลง (ล็อค <code>[...]</code>)
            </label>
            <div className="sb-inline-tools">
              <button
                type="button"
                className="sb-mini-btn"
                title="คัดลอกเนื้อร้องโดยลบ * สำหรับวางใน Suno"
                onClick={() => handleCopy('clean', stripEmphasisMarkers(lyrics))}
              >
                {copiedField === 'clean' ? <Check size={12} /> : <Copy size={12} />}
                <span>สำหรับ Suno</span>
              </button>
              <button
                type="button"
                className="sb-mini-btn"
                title="บันทึกไฟล์ .txt"
                onClick={handleExportTxt}
              >
                <FileText size={12} />
                <span>.TXT</span>
              </button>
            </div>
          </div>

          <div className="section-tag-bar">
            {QUICK_SECTION_TAGS.map((tag) => (
              <button
                key={tag}
                type="button"
                className="tag-insert-btn"
                onClick={() => insertSectionTag(tag)}
              >
                {tag}
              </button>
            ))}
          </div>

          <textarea
            ref={lyricsTextareaRef}
            id="lyricsInput"
            className="sb-textarea sb-textarea-lg"
            rows={10}
            value={lyrics}
            onChange={(e) => onLyricsChange(e.target.value)}
            placeholder="[Verse 1]&#10;พิมพ์เนื้อเพลงที่นี่...&#10;ใช้ *คำ* เน้นสี 1 หรือ **คำ** เน้นสี 2"
          />

          <div className="sb-syntax-row">
            <div className="sb-inline-tools">
              <button
                type="button"
                className="sb-mini-btn"
                onClick={() => wrapSelection('*')}
                title="คลุมคำแล้วกดเพื่อใส่ *เน้นสีหลัก*"
              >
                *เน้นสี 1*
              </button>
              <button
                type="button"
                className="sb-mini-btn"
                onClick={() => wrapSelection('**')}
                title="คลุมคำแล้วกดเพื่อใส่ **เน้นสีรอง**"
              >
                **เน้นสี 2**
              </button>
            </div>
            <span className="sb-char-count">
              {lyricStats.sectionCount} ท่อน · {lyricStats.lyricLineCount} บรรทัด
            </span>
          </div>
        </div>

        {/* 5. 24 DISTINCT TEMPLATES GALLERY */}
        <div className="sb-group">
          <div className="sb-label-row">
            <label className="sb-label">เทมเพลตดีไซน์ (24 แบบ · 8 เลย์เอาต์)</label>
            <span className="sb-hint-pill">
              #{activeTemplate.number} {activeTemplate.layoutLabel}
            </span>
          </div>

          <div className="cat-tabs">
            {TEMPLATE_CATEGORIES.map((c) => (
              <button
                key={c.id}
                type="button"
                className={`cat-tab ${category === c.id ? 'active' : ''}`}
                onClick={() => setCategory(c.id)}
              >
                {c.label}
              </button>
            ))}
          </div>

          <div className="template-grid">
            {filteredTemplates.map((tpl: PosterTemplate) => {
              const isActive = tpl.id === templateId;
              const isPosterLight = tpl.layout === 'poster' && !tpl.isLight;
              return (
                <button
                  key={tpl.id}
                  type="button"
                  className={`tpl-card ${isActive ? 'active' : ''}`}
                  onClick={() => onTemplateChange(tpl.id)}
                  style={{
                    background: `linear-gradient(135deg, ${tpl.colors.bg} 0%, ${tpl.colors.bgSecondary} 100%)`,
                    borderColor: isActive ? tpl.colors.accent1 : tpl.colors.cardBorder,
                  }}
                >
                  <div className="tpl-top">
                    <span className="tpl-num" style={{ color: tpl.colors.accent1 }}>
                      {tpl.number}
                    </span>
                    <span
                      className="tpl-layout-tag"
                      style={{
                        color: isPosterLight ? '#fff' : tpl.colors.muted,
                        borderColor: tpl.colors.cardBorder,
                      }}
                    >
                      {tpl.layoutLabel}
                    </span>
                  </div>
                  <div
                    className="tpl-name"
                    style={{
                      color: isPosterLight ? tpl.colors.accent1 : tpl.colors.title,
                      fontFamily: tpl.fonts.title,
                    }}
                  >
                    {tpl.name}
                  </div>
                  <div className="tpl-bottom">
                    <span className="tpl-thai" style={{ color: tpl.colors.muted }}>
                      {tpl.thaiTag}
                    </span>
                    <div className="tpl-dots">
                      <span style={{ background: tpl.colors.accent1 }} />
                      <span style={{ background: tpl.colors.accent2 }} />
                      <span style={{ background: tpl.colors.accent3 }} />
                    </div>
                  </div>
                </button>
              );
            })}
          </div>
        </div>

        {/* 6. LAYOUT, ALIGNMENT, LINE NUMBERS & AUTO-FIT */}
        <div className="sb-group">
          <div className="sb-label-row">
            <label className="sb-label">
              <Columns size={13} style={{ display: 'inline', marginRight: 5 }} />
              เลย์เอาต์ &amp; ขนาดตัวอักษร
            </label>
          </div>

          <div className="layout-controls">
            <div className="sb-segment sb-segment-cols">
              {(['auto', 1, 2, 3, 4] as ColumnMode[]).map((m) => (
                <button
                  key={String(m)}
                  type="button"
                  className={columnMode === m ? 'active' : ''}
                  onClick={() => onColumnModeChange(m)}
                  title={m === 'auto' ? 'จัดคอลัมน์อัตโนมัติ (สูงสุด 6 คอลัมน์)' : `${m} คอลัมน์`}
                >
                  {m === 'auto' ? 'Auto' : `${m} คอล.`}
                </button>
              ))}
            </div>

            <div className="sb-segment-row">
              <div className="sb-segment">
                <button
                  type="button"
                  className={alignMode === 'auto' ? 'active' : ''}
                  onClick={() => onAlignModeChange('auto')}
                >
                  จัดตามธีม
                </button>
                <button
                  type="button"
                  className={alignMode === 'left' ? 'active' : ''}
                  onClick={() => onAlignModeChange('left')}
                  title="ชิดซ้าย"
                >
                  <AlignLeft size={13} />
                </button>
                <button
                  type="button"
                  className={alignMode === 'center' ? 'active' : ''}
                  onClick={() => onAlignModeChange('center')}
                  title="กึ่งกลาง"
                >
                  <AlignCenter size={13} />
                </button>
              </div>

              <label className="autofit-check">
                <input
                  type="checkbox"
                  checked={showLineNumbers}
                  onChange={(e) => onShowLineNumbersChange(e.target.checked)}
                />
                <Hash size={12} />
                <span>เลขบรรทัด</span>
              </label>
            </div>

            <div className="sb-checks-stack">
              <label className="autofit-check">
                <input
                  type="checkbox"
                  checked={elastic}
                  onChange={(e) => onElasticChange(e.target.checked)}
                />
                <span>ยืดผืนผ้าใบตามเนื้อเพลง (ไม่ตัดทิ้ง)</span>
              </label>

              {elastic && (
                <label className="autofit-check">
                  <input
                    type="checkbox"
                    checked={splitLongSections}
                    onChange={(e) => onSplitLongSectionsChange(e.target.checked)}
                  />
                  <span>แบ่งท่อนยาวข้ามคอลัมน์อัตโนมัติ</span>
                </label>
              )}
            </div>

            <div className="scale-row">
              {!elastic ? (
                <label className="autofit-check">
                  <input
                    type="checkbox"
                    checked={autoFit}
                    onChange={(e) => onAutoFitChange(e.target.checked)}
                  />
                  <span>Auto-Fit พอดีกรอบ</span>
                </label>
              ) : (
                <span className="sb-micro-label">ขนาดตัวอักษรเนื้อเพลง:</span>
              )}

              <div className="slider-wrap">
                <input
                  type="range"
                  min={0.65}
                  max={1.25}
                  step={0.02}
                  value={manualFontScale}
                  onChange={(e) =>
                    onManualFontScaleChange(parseFloat(e.target.value))
                  }
                />
                <span className="scale-val">
                  {Math.round(manualFontScale * 100)}%
                </span>
              </div>
            </div>

            {layoutReport && elastic && (
              <div className="sb-layout-info">
                <span>
                  {canvasSize.width}×{canvasSize.height} px · {layoutReport.cols} คอลัมน์
                  {layoutReport.splitSections > 0
                    ? ` · แบ่ง ${layoutReport.splitSections} ท่อนยาว`
                    : ''}
                </span>
              </div>
            )}

            {layoutReport?.overflowing && (
              <div className="sb-overflow-warn" role="alert">
                <AlertTriangle size={14} />
                <span>
                  เนื้อเพลงล้นกรอบ {layoutReport.hiddenLines} บรรทัด — แนะนำเปิด &ldquo;ยืดผืนผ้าใบตามเนื้อเพลง&rdquo;
                </span>
              </div>
            )}
          </div>
        </div>
      </div>

      {/* STICKY EXPORT FOOTER */}
      <div className="sb-footer">
        <button
          type="button"
          className="btn-preview-full"
          onClick={onOpenFullscreen}
        >
          <Eye size={15} />
          <span>ดูตัวอย่างเต็มจอ</span>
        </button>

        <div className="export-btn-row">
          <button
            type="button"
            className="btn-export btn-png"
            disabled={exportingFormat !== null}
            onClick={() => onExport('png')}
          >
            <Download size={15} />
            <span>
              {exportingFormat === 'png'
                ? 'กำลังสร้าง PNG...'
                : `PNG (${activeRatio.label})`}
            </span>
          </button>

          <button
            type="button"
            className="btn-export btn-jpg"
            disabled={exportingFormat !== null}
            onClick={() => onExport('jpg')}
          >
            <Download size={15} />
            <span>
              {exportingFormat === 'jpg'
                ? 'กำลังสร้าง JPG...'
                : `JPG (${activeRatio.label})`}
            </span>
          </button>
        </div>

        <div className="export-meta-line">
          ส่งออกจริง {exportSize.width}×{exportSize.height} px
          {exportSize.scale < exportSize.preferred ? ` (สเกล ${exportSize.scale}×)` : ''} · คมชัดไม่ตัดสระไทย
        </div>
      </div>
    </aside>
  );
};
