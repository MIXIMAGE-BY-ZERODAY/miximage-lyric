import { toJpeg, toPng } from 'html-to-image';
import { AspectRatioConfig } from '../data/ratios';
import { PosterTemplate } from '../data/templates';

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

  const options = {
    width: ratio.width,
    height: ratio.height,
    canvasWidth: ratio.exportWidth,
    canvasHeight: ratio.exportHeight,
    pixelRatio: 1,
    backgroundColor: template.colors.bg,
    quality: format === 'jpg' ? 0.94 : 1,
    style: {
      transform: 'none',
      transformOrigin: 'top left',
      margin: '0',
    },
  };

  // Warmup pass helps Chromium materialize embedded Google Fonts inside foreignObject
  try {
    await toPng(node, { ...options, canvasWidth: Math.round(ratio.width * 0.5), canvasHeight: Math.round(ratio.height * 0.5) });
  } catch {
    // Ignore warmup failures and proceed to full export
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
