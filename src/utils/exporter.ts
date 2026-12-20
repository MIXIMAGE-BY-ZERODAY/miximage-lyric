import { toJpeg, toPng } from 'html-to-image';
import { AspectRatioConfig } from '../data/ratios';
import { PosterTemplate } from '../data/templates';
import { stripEmphasisMarkers } from './parser';

export interface ExportResult {
  filename: string;
  width: number;
  height: number;
  sizeMB: string;
  /** Multiplier actually used (lowered automatically for very long sheets) */
  scale: number;
}

/** Largest image the browser canvas can rasterise reliably; iOS is far more limited. */
function canvasLimits(): { maxSide: number; maxPixels: number } {
  const ua = navigator.userAgent;
  const isIOS =
    /iP(hone|ad|od)/.test(ua) || (/Macintosh/.test(ua) && navigator.maxTouchPoints > 1);
  return isIOS ? { maxSide: 8192, maxPixels: 14e6 } : { maxSide: 16000, maxPixels: 48e6 };
}

/** Preferred export multiplier, lowered just enough to stay inside the canvas limits. */
export function computeExportScale(cssW: number, cssH: number, preferred: number): number {
  if (cssW <= 0 || cssH <= 0) return preferred;
  const { maxSide, maxPixels } = canvasLimits();
  const capped = Math.min(
    preferred,
    maxSide / cssW,
    maxSide / cssH,
    Math.sqrt(maxPixels / (cssW * cssH)),
  );
  return Math.max(1, Math.floor(capped * 100) / 100);
}

/** Layout size of the sheet in whole CSS px (independent of the preview's scale transform). */
export function measureSheet(node: HTMLElement): { width: number; height: number } {
  const rect = node.getBoundingClientRect();
  const k = node.offsetWidth > 0 ? rect.width / node.offsetWidth : 1;
  const inv = k > 0 ? 1 / k : 1;
  return {
    width: Math.ceil(rect.width * inv - 0.01),
    height: Math.ceil(rect.height * inv - 0.01),
  };
}

function sanitizeFileName(title: string): string {
  const cleaned = title
    .trim()
    .replace(/[<>:"/\\|?*\x00-\x1F]/g, '')
    .replace(/\s+/g, '-')
    .slice(0, 64);
  return cleaned || 'MIX-NATTANONT-Lyric-Doc';
}

function dataUrlToBlob(dataUrl: string): Blob {
  const [header, base64] = dataUrl.split(',');
  const mimeMatch = header.match(/:(.*?);/);
  const mime = mimeMatch ? mimeMatch[1] : 'image/png';
  const binary = atob(base64);
  const len = binary.length;
  const bytes = new Uint8Array(len);
  for (let i = 0; i < len; i++) {
    bytes[i] = binary.charCodeAt(i);
  }
  return new Blob([bytes], { type: mime });
}

async function waitForImagesReady(root: HTMLElement): Promise<void> {
  const imgs = Array.from(root.querySelectorAll('img'));
  await Promise.all(
    imgs.map(async (img) => {
      if (!img.complete) {
        await new Promise<void>((resolve) => {
          img.addEventListener('load', () => resolve(), { once: true });
          img.addEventListener('error', () => resolve(), { once: true });
        });
      }
      if (typeof img.decode === 'function') {
        try {
          await img.decode();
        } catch {
          // Ignore decode failures for decorative images
        }
      }
    }),
  );
}

export async function copyToClipboard(text: string): Promise<boolean> {
  try {
    if (navigator.clipboard && window.isSecureContext) {
      await navigator.clipboard.writeText(text);
      return true;
    }
  } catch {
    // Fallback below
  }
  try {
    const ta = document.createElement('textarea');
    ta.value = text;
    ta.style.position = 'fixed';
    ta.style.top = '-9999px';
    ta.style.opacity = '0';
    document.body.appendChild(ta);
    ta.focus();
    ta.select();
    const ok = document.execCommand('copy');
    document.body.removeChild(ta);
    return ok;
  } catch {
    return false;
  }
}

export function exportLyricsTextFile(
  songTitle: string,
  docDate: string,
  sunoStyle: string,
  lyrics: string,
): string {
  const cleanTitle = songTitle.trim() || 'UNTITLED TRACK';
  const cleanLyrics = stripEmphasisMarkers(lyrics).trim();
  const content = [
    `TITLE: ${cleanTitle}`,
    `DATE: ${docDate || '-'}`,
    sunoStyle.trim() ? `SUNO STYLE: ${sunoStyle.trim()}` : '',
    '='.repeat(48),
    cleanLyrics,
    '='.repeat(48),
    'MIX_NATTANONT // ZERO-DAY — Suno Lyric Document Studio',
  ]
    .filter((line, idx, arr) => !(line === '' && arr[idx - 1] === ''))
    .join('\n\n');

  const blob = new Blob([content], { type: 'text/plain;charset=utf-8' });
  const filename = `${sanitizeFileName(cleanTitle)}_suno-lyrics.txt`;
  const url = URL.createObjectURL(blob);
  const a = document.createElement('a');
  a.href = url;
  a.download = filename;
  document.body.appendChild(a);
  a.click();
  document.body.removeChild(a);
  window.setTimeout(() => URL.revokeObjectURL(url), 1500);
  return filename;
}

export async function exportPosterImage(
  node: HTMLElement,
  format: 'png' | 'jpg',
  songTitle: string,
  ratio: AspectRatioConfig,
  template: PosterTemplate,
): Promise<ExportResult> {
  if (document.fonts && document.fonts.ready) {
    await document.fonts.ready;
  }
  await waitForImagesReady(node);

  // Export the sheet at its real size, however long it has stretched
  const css = measureSheet(node);
  const scale = computeExportScale(css.width, css.height, ratio.exportScale);
  const outWidth = Math.round(css.width * scale);
  const outHeight = Math.round(css.height * scale);

  const options = {
    width: css.width,
    height: css.height,
    canvasWidth: outWidth,
    canvasHeight: outHeight,
    pixelRatio: 1,
    backgroundColor: template.colors.bg,
    quality: format === 'jpg' ? 0.94 : 1,
    cacheBust: false,
    style: {
      transform: 'none',
      transformOrigin: 'top left',
      margin: '0',
    },
  };

  // Warmup pass helps Chromium materialize embedded Google Fonts inside foreignObject
  try {
    await toPng(node, {
      ...options,
      canvasWidth: Math.round(css.width * 0.5),
      canvasHeight: Math.round(css.height * 0.5),
    });
  } catch {
    // Proceed to main render pass
  }

  const dataUrl =
    format === 'png'
      ? await toPng(node, options)
      : await toJpeg(node, options);

  const blob = dataUrlToBlob(dataUrl);
  const ratioSlug = ratio.id.replace(':', 'x');
  const safeTitle = sanitizeFileName(songTitle);
  const filename = `${safeTitle}_${ratioSlug}_${template.id}_${outWidth}x${outHeight}.${format}`;

  const objectUrl = URL.createObjectURL(blob);
  const a = document.createElement('a');
  a.href = objectUrl;
  a.download = filename;
  document.body.appendChild(a);
  a.click();
  document.body.removeChild(a);
  window.setTimeout(() => URL.revokeObjectURL(objectUrl), 1500);

  const sizeMB = (blob.size / (1024 * 1024)).toFixed(2);
  return {
    filename,
    width: outWidth,
    height: outHeight,
    sizeMB,
    scale,
  };
}
