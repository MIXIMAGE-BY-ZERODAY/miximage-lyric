import { toJpeg, toPng } from 'html-to-image';
import { AspectRatioConfig } from '../data/ratios';
import { PosterTemplate } from '../data/templates';
import { stripEmphasisMarkers } from './parser';

export interface ExportResult {
  filename: string;
  width: number;
  height: number;
  sizeMB: string;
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

  const options = {
    width: ratio.width,
    height: ratio.height,
    canvasWidth: ratio.exportWidth,
    canvasHeight: ratio.exportHeight,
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
      canvasWidth: Math.round(ratio.width * 0.5),
      canvasHeight: Math.round(ratio.height * 0.5),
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
  const filename = `${safeTitle}_${ratioSlug}_${template.id}.${format}`;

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
    width: ratio.exportWidth,
    height: ratio.exportHeight,
    sizeMB,
  };
}
