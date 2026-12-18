import React, { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import { Maximize2, Minimize2, ZoomIn } from 'lucide-react';
import { FullscreenModal } from './components/FullscreenModal';
import {
  AlignMode,
  ColumnMode,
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
import { exportPosterImage } from './utils/exporter';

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
}

const VALID_COLUMNS: ColumnMode[] = ['auto', 1, 2, 3];
const VALID_STYLE_MODES: StyleDisplayMode[] = ['chips', 'bar'];
const VALID_ALIGN_MODES: AlignMode[] = ['auto', 'left', 'center'];

function clampScale(val: unknown): number {
  if (typeof val !== 'number' || !Number.isFinite(val)) return 1;
  return Math.max(0.65, Math.min(1.25, val));
}

function loadSavedState(): SavedState {
  const defaults: SavedState = {
    songTitle: DEFAULT_SONG_TITLE,
    docDate: getTodayDateString(),
    sunoStyle: DEFAULT_SUNO_STYLE,
    lyrics: DEFAULT_LYRICS,
    ratioId: '4:5',
    templateId: TEMPLATES[0].id,
    columnMode: 'auto',
    styleDisplayMode: 'chips',
    alignMode: 'auto',
    showLineNumbers: false,
    autoFit: true,
    manualFontScale: 1,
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
  const [isOverflowing, setIsOverflowing] = useState(false);

  const [zoomMode, setZoomMode] = useState<'fit' | '75' | '100'>('fit');
  const [fitScale, setFitScale] = useState(0.55);
  const [isFullscreen, setIsFullscreen] = useState(false);
  const [exportingFormat, setExportingFormat] = useState<'png' | 'jpg' | null>(null);
  const [toast, setToast] = useState<string | null>(null);

  const stageRef = useRef<HTMLDivElement | null>(null);
  const posterRef = useRef<HTMLDivElement | null>(null);
  const toastTimerRef = useRef<number | null>(null);

  const ratio = RATIO_MAP[ratioId];
  const template = TEMPLATE_MAP[templateId] ?? TEMPLATES[0];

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
    };
    try {
      localStorage.setItem(STORAGE_KEY, JSON.stringify(payload));
    } catch {
      // Ignore storage quota errors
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
  ]);

  // Fit preview smoothly inside right workspace pane
  useEffect(() => {
    const el = stageRef.current;
    if (!el) return;
    const compute = () => {
      const padX = 52;
      const padY = 52;
      const sx = (el.clientWidth - padX) / ratio.width;
      const sy = (el.clientHeight - padY) / ratio.height;
      setFitScale(Math.max(0.2, Math.min(0.95, sx, sy)));
    };
    compute();
    const ro = new ResizeObserver(compute);
    ro.observe(el);
    return () => ro.disconnect();
  }, [ratio.width, ratio.height]);

  const previewScale = zoomMode === 'fit' ? fitScale : zoomMode === '75' ? 0.75 : 1;

  const handleExport = useCallback(
    async (format: 'png' | 'jpg') => {
      const node = posterRef.current;
      if (!node || exportingFormat) return;
      setExportingFormat(format);
      try {
        const res = await exportPosterImage(
          node,
          format,
          songTitle,
          ratio,
          template,
        );
        notify(
          `✓ ส่งออก ${format.toUpperCase()} (${ratio.label}) สำเร็จ! ${res.width}×${res.height}px · ${res.sizeMB} MB`,
        );
      } catch (err) {
        console.error(err);
        notify('เกิดข้อผิดพลาดในการส่งออกรูปภาพ กรุณาลองใหม่อีกครั้ง');
      } finally {
        setExportingFormat(null);
      }
    },
    [exportingFormat, notify, ratio, songTitle, template],
  );

  const handleResetDefault = useCallback(() => {
    setSongTitle(DEFAULT_SONG_TITLE);
    setDocDate(getTodayDateString());
    setSunoStyle(DEFAULT_SUNO_STYLE);
    setLyrics(DEFAULT_LYRICS);
    setRatioId('4:5');
    setTemplateId(TEMPLATES[0].id);
    setColumnMode('auto');
    setStyleDisplayMode('chips');
    setAlignMode('auto');
    setShowLineNumbers(false);
    setAutoFit(true);
    setManualFontScale(1);
    notify('รีเซ็ตกลับเป็นค่าเริ่มต้นแล้ว');
  }, [notify]);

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
        onRatioChange={setRatioId}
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
        isOverflowing={isOverflowing}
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
              {ratio.exportWidth} × {ratio.exportHeight} px
            </span>
          </div>

          <div className="preview-zoom-bar">
            <ZoomIn size={14} className="zoom-icon" />
            <button
              type="button"
              className={zoomMode === 'fit' ? 'active' : ''}
              onClick={() => setZoomMode('fit')}
            >
              Fit ({Math.round(fitScale * 100)}%)
            </button>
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
              width: ratio.width * previewScale,
              height: ratio.height * previewScale,
            }}
          >
            <div
              className="poster-scale-inner"
              style={{
                transform: `scale(${previewScale})`,
                transformOrigin: 'top left',
                width: ratio.width,
                height: ratio.height,
              }}
            >
              <PosterCanvas
                posterRef={posterRef}
                songTitle={songTitle}
                docDate={docDate}
                sunoStyle={sunoStyle}
                lyrics={lyrics}
                template={template}
                ratio={ratio}
                columnMode={columnMode}
                styleDisplayMode={styleDisplayMode}
                alignMode={alignMode}
                showLineNumbers={showLineNumbers}
                autoFit={autoFit}
                manualFontScale={manualFontScale}
                onOverflowChange={setIsOverflowing}
              />
            </div>
          </div>
        </div>
      </section>

      <FullscreenModal
        isOpen={isFullscreen}
        onClose={() => setIsFullscreen(false)}
        songTitle={songTitle}
        docDate={docDate}
        sunoStyle={sunoStyle}
        lyrics={lyrics}
        template={template}
        ratio={ratio}
        columnMode={columnMode}
        styleDisplayMode={styleDisplayMode}
        alignMode={alignMode}
        showLineNumbers={showLineNumbers}
        autoFit={autoFit}
        manualFontScale={manualFontScale}
        onExport={handleExport}
        exportingFormat={exportingFormat}
      />

      {toast && <div className="studio-toast">{toast}</div>}
    </div>
  );
};

export default App;
