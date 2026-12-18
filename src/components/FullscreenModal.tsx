import React, { useEffect, useRef, useState } from 'react';
import { Download, X } from 'lucide-react';
import { AspectRatioConfig } from '../data/ratios';
import { PosterTemplate } from '../data/templates';
import {
  AlignMode,
  ColumnMode,
  PosterCanvas,
  StyleDisplayMode,
} from './PosterCanvas';

interface FullscreenModalProps {
  isOpen: boolean;
  onClose: () => void;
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
  onExport: (format: 'png' | 'jpg') => void;
  exportingFormat: 'png' | 'jpg' | null;
}

export const FullscreenModal: React.FC<FullscreenModalProps> = ({
  isOpen,
  onClose,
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
  onExport,
  exportingFormat,
}) => {
  const stageRef = useRef<HTMLDivElement | null>(null);
  const [scale, setScale] = useState(0.5);

  useEffect(() => {
    if (!isOpen) return;
    const onKeyDown = (e: KeyboardEvent) => {
      if (e.key === 'Escape') onClose();
    };
    window.addEventListener('keydown', onKeyDown);
    return () => window.removeEventListener('keydown', onKeyDown);
  }, [isOpen, onClose]);

  useEffect(() => {
    if (!isOpen || !stageRef.current) return;
    const compute = () => {
      const el = stageRef.current;
      if (!el) return;
      const pad = 48;
      const sx = (el.clientWidth - pad) / ratio.width;
      const sy = (el.clientHeight - pad) / ratio.height;
      setScale(Math.max(0.15, Math.min(1, sx, sy)));
    };
    compute();
    const ro = new ResizeObserver(compute);
    ro.observe(stageRef.current);
    return () => ro.disconnect();
  }, [isOpen, ratio.width, ratio.height]);

  if (!isOpen) return null;

  return (
    <div className="fs-backdrop" onClick={onClose}>
      <div className="fs-topbar" onClick={(e) => e.stopPropagation()}>
        <div className="fs-info">
          <strong>{songTitle || 'UNTITLED TRACK'}</strong>
          <span>
            {ratio.label} ({ratio.exportWidth}×{ratio.exportHeight} px) · #
            {template.number} {template.name} ({template.layoutLabel})
          </span>
        </div>
        <div className="fs-actions">
          <button
            type="button"
            className="btn-export btn-png fs-btn"
            disabled={exportingFormat !== null}
            onClick={() => onExport('png')}
          >
            <Download size={14} />
            <span>PNG</span>
          </button>
          <button
            type="button"
            className="btn-export btn-jpg fs-btn"
            disabled={exportingFormat !== null}
            onClick={() => onExport('jpg')}
          >
            <Download size={14} />
            <span>JPG</span>
          </button>
          <button
            type="button"
            className="fs-close-btn"
            onClick={onClose}
            aria-label="ปิดหน้าต่างเต็มจอ"
          >
            <X size={18} />
          </button>
        </div>
      </div>

      <div
        className="fs-stage"
        ref={stageRef}
        onClick={(e) => e.stopPropagation()}
      >
        <div
          style={{
            width: ratio.width * scale,
            height: ratio.height * scale,
            position: 'relative',
          }}
        >
          <div
            style={{
              transform: `scale(${scale})`,
              transformOrigin: 'top left',
              width: ratio.width,
              height: ratio.height,
            }}
          >
            <PosterCanvas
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
            />
          </div>
        </div>
      </div>
    </div>
  );
};
