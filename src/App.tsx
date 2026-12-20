import React, { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import { Maximize2, Minimize2, ZoomIn } from 'lucide-react';
import { FullscreenModal } from './components/FullscreenModal';
import {
  AlignMode,
  ColumnMode,
  LayoutReport,
  PosterCanvas,
  StyleDisplayMode,
} from './components/PosterCanvas';
import { Sidebar } from './components/Sidebar';
import { RATIO_MAP, RatioId } from './data/ratios';
import {
  DEFAULT_LYRICS,
  DEFAULT_SONG_TITLE,
  DEFAULT_SUNO_STYLE,
  getTodayDateString,
} from './data/sunoPresets';
import { TEMPLATE_MAP, TEMPLATES } from './data/templates';
import { computeExportScale, exportPosterImage } from './utils/exporter';

const STORAGE_KEY = 'mix_nattanont_lyric_studio_v2';

interface SavedState {
  songTitle: string;
  docDate: string;
  sunoStyle: string;
  lyrics: string;
  ratioId: RatioId;
  templateId: string;
  columnMode: ColumnMode;
  styleDisplayMode: StyleDisplayMode;
  alignMode: AlignMode;
  showLineNumbers: boolean;
  autoFit: boolean;
  manualFontScale: number;
  /** Missing in saves from older versions → default true */
  elastic?: boolean;
  splitLongSections?: boolean;
  customLogo?: string | null;
  logoScale?: number;
  logoOpacity?: number;
}

const VALID_COLUMNS: ColumnMode[] = ['auto', 1, 2, 3, 4];
const VALID_STYLE_MODES: StyleDisplayMode[] = ['chips', 'bar'];
const VALID_ALIGN_MODES: AlignMode[] = ['auto', 'left', 'center'];

type ZoomMode = 'fit' | 'all' | '75' | '100';

function clampScale(val: unknown): number {
  if (typeof val !== 'number' || !Number.isFinite(val)) return 1;
  return Math.max(0.65, Math.min(1.25, val));
}

function clampLogoScale(val: unknown): number {
  if (typeof val !== 'number' || !Number.isFinite(val)) return 100;
  return Math.max(40, Math.min(220, Math.round(val / 5) * 5));
}

function clampLogoOpacity(val: unknown): number {
  if (typeof val !== 'number' || !Number.isFinite(val)) return 100;
  return Math.max(10, Math.min(100, Math.round(val / 5) * 5));
}

function loadSavedState(): SavedState {
  const defaults: SavedState = {
    songTitle: DEFAULT_SONG_TITLE,
    docDate: getTodayDateString(),
    sunoStyle: DEFAULT_SUNO_STYLE,
    lyrics: DEFAULT_LYRICS,
    ratioId: '3:4',
    templateId: TEMPLATES[0].id,
    columnMode: 'auto',
    styleDisplayMode: 'chips',
    alignMode: 'auto',
    showLineNumbers: false,
    autoFit: true,
    manualFontScale: 1,
    elastic: true,
    splitLongSections: true,
    customLogo: null,
    logoScale: 100,
    logoOpacity: 100,
  };
  try {
    const raw = localStorage.getItem(STORAGE_KEY);
    if (!raw) return defaults;
    const parsed = JSON.parse(raw) as Partial<SavedState>;
    return {
      songTitle:
        typeof parsed.songTitle === 'string' ? parsed.songTitle : defaults.songTitle,
      docDate:
        typeof parsed.docDate === 'string' && parsed.docDate.trim()
          ? parsed.docDate
          : defaults.docDate,
      sunoStyle:
        typeof parsed.sunoStyle === 'string' ? parsed.sunoStyle : defaults.sunoStyle,
      lyrics: typeof parsed.lyrics === 'string' ? parsed.lyrics : defaults.lyrics,
      ratioId:
        parsed.ratioId && parsed.ratioId in RATIO_MAP ? parsed.ratioId : defaults.ratioId,
      templateId:
        parsed.templateId && parsed.templateId in TEMPLATE_MAP
          ? parsed.templateId
          : defaults.templateId,
      columnMode: VALID_COLUMNS.includes(parsed.columnMode as ColumnMode)
        ? (parsed.columnMode as ColumnMode)
        : defaults.columnMode,
      styleDisplayMode: VALID_STYLE_MODES.includes(
        parsed.styleDisplayMode as StyleDisplayMode,
      )
        ? (parsed.styleDisplayMode as StyleDisplayMode)
        : defaults.styleDisplayMode,
      alignMode: VALID_ALIGN_MODES.includes(parsed.alignMode as AlignMode)
        ? (parsed.alignMode as AlignMode)
        : defaults.alignMode,
      showLineNumbers:
        typeof parsed.showLineNumbers === 'boolean'
          ? parsed.showLineNumbers
          : defaults.showLineNumbers,
      autoFit: typeof parsed.autoFit === 'boolean' ? parsed.autoFit : defaults.autoFit,
      manualFontScale: clampScale(parsed.manualFontScale),
      elastic: typeof parsed.elastic === 'boolean' ? parsed.elastic : true,
      splitLongSections:
        typeof parsed.splitLongSections === 'boolean' ? parsed.splitLongSections : true,
      customLogo:
        typeof parsed.customLogo === 'string' && parsed.customLogo.startsWith('data:image/')
          ? parsed.customLogo
          : null,
      logoScale: clampLogoScale(parsed.logoScale),
      logoOpacity: clampLogoOpacity(parsed.logoOpacity),
    };
  } catch {
    return defaults;
  }
}

export const App: React.FC = () => {
  const initial = useMemo(() => loadSavedState(), []);

  const [songTitle, setSongTitle] = useState(initial.songTitle);
  const [docDate, setDocDate] = useState(initial.docDate);
  const [sunoStyle, setSunoStyle] = useState(initial.sunoStyle);
  const [lyrics, setLyrics] = useState(initial.lyrics);
  const [ratioId, setRatioId] = useState<RatioId>(initial.ratioId);
  const [templateId, setTemplateId] = useState(initial.templateId);
  const [columnMode, setColumnMode] = useState<ColumnMode>(initial.columnMode);
  const [styleDisplayMode, setStyleDisplayMode] = useState<StyleDisplayMode>(
    initial.styleDisplayMode,
  );
  const [alignMode, setAlignMode] = useState<AlignMode>(initial.alignMode);
  const [showLineNumbers, setShowLineNumbers] = useState(initial.showLineNumbers);
  const [autoFit, setAutoFit] = useState(initial.autoFit);
  const [manualFontScale, setManualFontScale] = useState(initial.manualFontScale);
  const [elastic, setElastic] = useState(initial.elastic ?? true);
  const [splitLongSections, setSplitLongSections] = useState(
    initial.splitLongSections ?? true,
  );
  const [customLogo, setCustomLogo] = useState<string | null>(initial.customLogo ?? null);
  const [logoScale, setLogoScale] = useState<number>(initial.logoScale ?? 100);
  const [logoOpacity, setLogoOpacity] = useState<number>(initial.logoOpacity ?? 100);
  const [layoutReport, setLayoutReport] = useState<LayoutReport | null>(null);
  // Real sheet size as reported by the canvas; reset to the base size on ratio change
  const [sheetSize, setSheetSize] = useState(() => ({
    w: RATIO_MAP[initial.ratioId].width,
    h: RATIO_MAP[initial.ratioId].height,
  }));

  const [zoomMode, setZoomMode] = useState<ZoomMode>('fit');
  const [view, setView] = useState({ fitAll: 0.55, fitWide: 0.55, fitTall: 0.55 });
  const [isFullscreen, setIsFullscreen] = useState(false);
  const [exportingFormat, setExportingFormat] = useState<'png' | 'jpg' | null>(null);
  const [toast, setToast] = useState<string | null>(null);

  const stageRef = useRef<HTMLDivElement | null>(null);
  const posterRef = useRef<HTMLDivElement | null>(null);
  const toastTimerRef = useRef<number | null>(null);

  const ratio = RATIO_MAP[ratioId];
  const template = TEMPLATE_MAP[templateId] ?? TEMPLATES[0];

  const canvasW = sheetSize.w;
  const canvasH = sheetSize.h;
  const exportScale = useMemo(
    () => computeExportScale(canvasW, canvasH, ratio.exportScale),
    [canvasW, canvasH, ratio.exportScale],
  );
  const exportSize = useMemo(
    () => ({
      width: Math.round(canvasW * exportScale),
      height: Math.round(canvasH * exportScale),
      scale: exportScale,
      preferred: ratio.exportScale,
    }),
    [canvasW, canvasH, exportScale, ratio.exportScale],
  );

  const handleSizeChange = useCallback((w: number, h: number) => {
    setSheetSize((prev) => (prev.w === w && prev.h === h ? prev : { w, h }));
  }, []);

  const handleRatioChange = useCallback((id: RatioId) => {
    setRatioId(id);
    const next = RATIO_MAP[id];
    setSheetSize({ w: next.width, h: next.height });
  }, []);

  const handleTemplateChange = useCallback((id: string) => {
    setTemplateId(id);
    const tpl = TEMPLATE_MAP[id];
    if (tpl) {
      setShowLineNumbers(Boolean(tpl.defaultLineNumbers));
    }
  }, []);

  const notify = useCallback((msg: string) => {
    setToast(msg);
    if (toastTimerRef.current) {
      window.clearTimeout(toastTimerRef.current);
    }
    toastTimerRef.current = window.setTimeout(() => {
      setToast(null);
    }, 3200);
  }, []);

  useEffect(() => {
    return () => {
      if (toastTimerRef.current) {
        window.clearTimeout(toastTimerRef.current);
      }
    };
  }, []);

  // Auto-save to localStorage
  useEffect(() => {
    const payload: SavedState = {
      songTitle,
      docDate,
      sunoStyle,
      lyrics,
      ratioId,
      templateId,
      columnMode,
      styleDisplayMode,
      alignMode,
      showLineNumbers,
      autoFit,
      manualFontScale,
      elastic,
      splitLongSections,
      customLogo,
      logoScale,
      logoOpacity,
    };
    try {
      localStorage.setItem(STORAGE_KEY, JSON.stringify(payload));
    } catch {
      // If a large custom logo exceeds quota, still persist everything else without it
      try {
        localStorage.setItem(
          STORAGE_KEY,
          JSON.stringify({ ...payload, customLogo: null }),
        );
      } catch {
        // Ignore storage quota errors
      }
    }
  }, [
    songTitle,
    docDate,
    sunoStyle,
    lyrics,
    ratioId,
    templateId,
    columnMode,
    styleDisplayMode,
    alignMode,
    showLineNumbers,
    autoFit,
    manualFontScale,
    elastic,
    splitLongSections,
    customLogo,
    logoScale,
    logoOpacity,
  ]);

  // Fit preview inside the right workspace pane, in three flavours:
  // whole sheet, width-fills (scroll down long sheets), height-fills (scroll wide sheets)
  useEffect(() => {
    const el = stageRef.current;
    if (!el) return;
    const compute = () => {
      const padX = 52;
      const padY = 52;
      const clamp = (v: number) => Math.max(0.05, Math.min(0.95, v));
      const sx = clamp((el.clientWidth - padX) / canvasW);
      const sy = clamp((el.clientHeight - padY) / canvasH);
      setView({ fitAll: Math.min(sx, sy), fitWide: sx, fitTall: sy });
    };
    compute();
    const ro = new ResizeObserver(compute);
    ro.observe(el);
    return () => ro.disconnect();
  }, [canvasW, canvasH]);

  // "Fit" keeps the whole sheet on screen only while it stays readable;
  // longer/wider sheets scroll in read mode instead of shrinking to a thumbnail.
  const READABLE_MIN = 0.5;
  const fitKind: 'all' | 'wide' | 'tall' =
    view.fitAll >= READABLE_MIN ? 'all' : view.fitWide >= view.fitTall ? 'wide' : 'tall';
  const fitScale =
    fitKind === 'all' ? view.fitAll : fitKind === 'wide' ? view.fitWide : view.fitTall;
  const previewScale =
    zoomMode === 'fit'
      ? fitScale
      : zoomMode === 'all'
        ? view.fitAll
        : zoomMode === '75'
          ? 0.75
          : 1;

  const handleExport = useCallback(
    async (format: 'png' | 'jpg') => {
      const node = posterRef.current;
      if (!node || exportingFormat) return;
      // Locked frame only: never ship a silently truncated lyric sheet without saying so
      if (layoutReport?.overflowing) {
        const ok = window.confirm(
          `เนื้อเพลงล้นกรอบ ${layoutReport.hiddenLines} บรรทัด — ไฟล์ที่ส่งออกจะไม่มีบรรทัดเหล่านี้\n\nกด "ตกลง" เพื่อส่งออกตามนี้ หรือ "ยกเลิก" แล้วเปิด "ยืดผืนผ้าใบตามเนื้อเพลง" เพื่อให้ครบทุกบรรทัด`,
        );
        if (!ok) return;
      }
      setExportingFormat(format);
      try {
        const res = await exportPosterImage(
          node,
          format,
          songTitle,
          ratio,
          template,
        );
        const scaled =
          res.scale < ratio.exportScale ? ` · สเกล ${res.scale}× (ภาพยาวมาก)` : '';
        notify(
          `✓ ส่งออก ${format.toUpperCase()} ${res.width}×${res.height}px (${ratio.label}) สำเร็จ! ${res.sizeMB} MB${scaled}`,
        );
      } catch (err) {
        console.error(err);
        notify('เกิดข้อผิดพลาดในการส่งออกรูปภาพ กรุณาลองใหม่อีกครั้ง');
      } finally {
        setExportingFormat(null);
      }
    },
    [exportingFormat, layoutReport, notify, ratio, songTitle, template],
  );

  const handleResetDefault = useCallback(() => {
    setSongTitle(DEFAULT_SONG_TITLE);
    setDocDate(getTodayDateString());
    setSunoStyle(DEFAULT_SUNO_STYLE);
    setLyrics(DEFAULT_LYRICS);
    setRatioId('3:4');
    setTemplateId(TEMPLATES[0].id);
    setColumnMode('auto');
    setStyleDisplayMode('chips');
    setAlignMode('auto');
    setShowLineNumbers(false);
    setAutoFit(true);
    setManualFontScale(1);
    setElastic(true);
    setSplitLongSections(true);
    setCustomLogo(null);
    setLogoScale(100);
    setLogoOpacity(100);
    notify('รีเซ็ตกลับเป็นค่าเริ่มต้นแล้ว');
  }, [notify]);

  const canvasProps = {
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
    customLogo,
    logoScale,
    logoOpacity,
  };

  return (
    <div className="studio-app">
      <Sidebar
        songTitle={songTitle}
        onSongTitleChange={setSongTitle}
        docDate={docDate}
        onDocDateChange={setDocDate}
        sunoStyle={sunoStyle}
        onSunoStyleChange={setSunoStyle}
        lyrics={lyrics}
        onLyricsChange={setLyrics}
        ratioId={ratioId}
        onRatioChange={handleRatioChange}
        templateId={templateId}
        onTemplateChange={handleTemplateChange}
        columnMode={columnMode}
        onColumnModeChange={setColumnMode}
        styleDisplayMode={styleDisplayMode}
        onStyleDisplayModeChange={setStyleDisplayMode}
        alignMode={alignMode}
        onAlignModeChange={setAlignMode}
        showLineNumbers={showLineNumbers}
        onShowLineNumbersChange={setShowLineNumbers}
        autoFit={autoFit}
        onAutoFitChange={setAutoFit}
        manualFontScale={manualFontScale}
        onManualFontScaleChange={setManualFontScale}
        elastic={elastic}
        onElasticChange={setElastic}
        splitLongSections={splitLongSections}
        onSplitLongSectionsChange={setSplitLongSections}
        customLogo={customLogo}
        onCustomLogoChange={setCustomLogo}
        logoScale={logoScale}
        onLogoScaleChange={(v) => setLogoScale(clampLogoScale(v))}
        logoOpacity={logoOpacity}
        onLogoOpacityChange={(v) => setLogoOpacity(clampLogoOpacity(v))}
        layoutReport={layoutReport}
        canvasSize={{ width: canvasW, height: canvasH }}
        exportSize={exportSize}
        onExport={handleExport}
        exportingFormat={exportingFormat}
        onOpenFullscreen={() => setIsFullscreen(true)}
        onResetDefault={handleResetDefault}
        onNotify={notify}
      />

      {/* RIGHT LIVE PREVIEW WORKSPACE */}
      <section className="preview-pane">
        <div className="preview-toolbar">
          <div className="preview-meta">
            <span className="meta-badge ratio-badge">{ratio.label}</span>
            <span className="meta-badge tpl-badge">
              #{template.number} {template.name} · {template.layoutLabel}
            </span>
            <span className="meta-dims">
              {canvasW} × {canvasH} px · export {exportSize.width} × {exportSize.height} px
            </span>
          </div>

          <div className="preview-zoom-bar">
            <ZoomIn size={14} className="zoom-icon" />
            <button
              type="button"
              className={zoomMode === 'fit' ? 'active' : ''}
              onClick={() => setZoomMode('fit')}
              title={
                fitKind === 'all'
                  ? 'แสดงทั้งภาพพอดีหน้าจอ'
                  : fitKind === 'wide'
                    ? 'ภาพยาวมาก — กว้างเต็มหน้าจอ เลื่อนดูตามยาวได้'
                    : 'ภาพกว้างมาก — สูงเต็มหน้าจอ เลื่อนดูด้านข้างได้'
              }
            >
              {fitKind === 'all' ? 'Fit' : fitKind === 'wide' ? 'Fit กว้าง' : 'Fit สูง'} (
              {Math.round(fitScale * 100)}%)
            </button>
            {fitKind !== 'all' && (
              <button
                type="button"
                className={zoomMode === 'all' ? 'active' : ''}
                onClick={() => setZoomMode('all')}
                title="ย่อให้เห็นทั้งภาพในหน้าจอเดียว"
              >
                ทั้งภาพ ({Math.round(view.fitAll * 100)}%)
              </button>
            )}
            <button
              type="button"
              className={zoomMode === '75' ? 'active' : ''}
              onClick={() => setZoomMode('75')}
            >
              75%
            </button>
            <button
              type="button"
              className={zoomMode === '100' ? 'active' : ''}
              onClick={() => setZoomMode('100')}
            >
              100%
            </button>
            <button
              type="button"
              className="zoom-fs-btn"
              onClick={() => setIsFullscreen(true)}
              title="ดูเต็มจอ"
            >
              {isFullscreen ? <Minimize2 size={14} /> : <Maximize2 size={14} />}
            </button>
          </div>
        </div>

        <div className="preview-stage" ref={stageRef}>
          <div
            className="poster-scale-box"
            style={{
              width: canvasW * previewScale,
              height: canvasH * previewScale,
            }}
          >
            <div
              className="poster-scale-inner"
              style={{
                transform: `scale(${previewScale})`,
                transformOrigin: 'top left',
                width: canvasW,
                height: canvasH,
              }}
            >
              <PosterCanvas
                posterRef={posterRef}
                onSizeChange={handleSizeChange}
                onLayoutChange={setLayoutReport}
                {...canvasProps}
              />
            </div>
          </div>
        </div>
      </section>

      <FullscreenModal
        isOpen={isFullscreen}
        onClose={() => setIsFullscreen(false)}
        canvasSize={{ width: canvasW, height: canvasH }}
        onExport={handleExport}
        exportingFormat={exportingFormat}
        {...canvasProps}
      />

      {toast && <div className="studio-toast">{toast}</div>}
    </div>
  );
};

export default App;
