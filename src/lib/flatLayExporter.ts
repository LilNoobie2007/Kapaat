/**
 * Magazine flat-lay poster for WhatsApp: draws a look's cutouts, colour swatches, the Mumbai
 * date and the Kapaat watermark on an HTML5 canvas and shares or downloads it as PNG.
 * Depends on the image loader and the Garment type; layout maths is pure and unit-tested.
 */
import type { Garment } from '../types/garment';
import { loadGarmentImage } from './imageLoader';

/** The serif stamp printed along the bottom of every poster (CLAUDE.md section 4). */
export const WATERMARK_TEXT = 'CURATED ON Kapaat · BY KEVIN MAKWANA';

/** Poster width in pixels (4:5, WhatsApp-friendly). */
export const POSTER_W = 1080;
/** Poster height in pixels. */
export const POSTER_H = 1350;
/** Most pieces drawn on one poster. */
export const MAX_FLATLAY_ITEMS = 5;

/** A rectangle in canvas pixels. */
export interface Rect {
  /** Left edge. */
  x: number;
  /** Top edge. */
  y: number;
  /** Width. */
  w: number;
  /** Height. */
  h: number;
}

/**
 * Cells for the garment cutouts.
 *
 * @param count - Number of pieces (clamped to 1 to {@link MAX_FLATLAY_ITEMS}).
 * @param area - The rectangle available for the pieces.
 * @param gap - Space between cells in pixels.
 * @returns One cell per piece, inside `area`, never overlapping. One piece fills the area;
 * two sit side by side; three put the first large on the left with two stacked on the right;
 * four make a grid; five add a wide cell on the bottom.
 */
export function flatLayLayout(count: number, area: Rect, gap = 24): Rect[] {
  const n = Math.max(1, Math.min(MAX_FLATLAY_ITEMS, Math.floor(count)));
  const { x, y, w, h } = area;
  const halfW = (w - gap) / 2;
  const halfH = (h - gap) / 2;
  const thirdH = (h - 2 * gap) / 3;
  switch (n) {
    case 1:
      return [{ x, y, w, h }];
    case 2:
      return [{ x, y, w: halfW, h }, { x: x + halfW + gap, y, w: halfW, h }];
    case 3:
      return [{ x, y, w: halfW, h }, { x: x + halfW + gap, y, w: halfW, h: halfH }, { x: x + halfW + gap, y: y + halfH + gap, w: halfW, h: halfH }];
    case 4:
      return [{ x, y, w: halfW, h: halfH }, { x: x + halfW + gap, y, w: halfW, h: halfH }, { x, y: y + halfH + gap, w: halfW, h: halfH }, { x: x + halfW + gap, y: y + halfH + gap, w: halfW, h: halfH }];
    default:
      return [
        { x, y, w: halfW, h: thirdH * 2 + gap },
        { x: x + halfW + gap, y, w: halfW, h: thirdH },
        { x: x + halfW + gap, y: y + thirdH + gap, w: halfW, h: thirdH },
        { x, y: y + thirdH * 2 + 2 * gap, w: halfW, h: thirdH },
        { x: x + halfW + gap, y: y + thirdH * 2 + 2 * gap, w: halfW, h: thirdH },
      ];
  }
}

/**
 * Fits an image inside a cell without cropping.
 *
 * @param imageW - Image width.
 * @param imageH - Image height.
 * @param cell - The cell.
 * @param padding - Breathing room inside the cell.
 * @returns Where to draw the image: centred, as large as fits, aspect ratio kept.
 */
export function fitContain(imageW: number, imageH: number, cell: Rect, padding = 16): Rect {
  const availW = Math.max(1, cell.w - padding * 2);
  const availH = Math.max(1, cell.h - padding * 2);
  const scale = Math.min(availW / Math.max(1, imageW), availH / Math.max(1, imageH));
  const w = imageW * scale;
  const h = imageH * scale;
  return { x: cell.x + (cell.w - w) / 2, y: cell.y + (cell.h - h) / 2, w, h };
}

/**
 * Chooses the pieces to print and their colours.
 *
 * @param items - The look's pieces (and layer, if any), in dressing order.
 * @returns Up to five pieces, and up to five distinct colour swatches (dominant colours first).
 */
export function posterContent(items: readonly Garment[]): { pieces: Garment[]; swatches: string[] } {
  const pieces = items.slice(0, MAX_FLATLAY_ITEMS);
  const swatches: string[] = [];
  for (const g of pieces) for (const hex of [g.dominant_hex, g.accent_hex]) if (hex && !swatches.includes(hex.toLowerCase())) swatches.push(hex.toLowerCase());
  return { pieces, swatches: swatches.slice(0, 5) };
}

/**
 * Formats the poster's date stamp.
 *
 * @param day - Mumbai date, `YYYY-MM-DD`.
 * @returns For example `WEDNESDAY, 24 DECEMBER 2026`; the input unchanged if it is malformed.
 */
export function dateStamp(day: string): string {
  const match = /^(\d{4})-(\d{2})-(\d{2})$/.exec(day);
  if (!match) return day;
  const date = new Date(Date.UTC(Number(match[1]), Number(match[2]) - 1, Number(match[3])));
  if (Number.isNaN(date.getTime())) return day;
  return new Intl.DateTimeFormat('en-IN', { weekday: 'long', day: 'numeric', month: 'long', year: 'numeric', timeZone: 'UTC' }).format(date).replace(/^(\w+),? /, '$1, ').toUpperCase();
}

/** What {@link renderFlatLay} needs. */
export interface FlatLayInput {
  /** The look's pieces. */
  items: readonly Garment[];
  /** Mumbai date, `YYYY-MM-DD`. */
  day: string;
  /** Headline, e.g. "Today's edit". */
  title: string;
}

const SERIF = '"Cormorant Garamond", Georgia, "Times New Roman", serif';
const COLORS = { canvas: '#F6F3EE', card: '#FDFBF7', stone: '#E7E2D8', ink: '#1C1917', muted: '#6B645C', brass: '#A6894B' };

async function loadBitmap(path: string): Promise<ImageBitmap | null> {
  const blob = await loadGarmentImage(path);
  if (!blob) return null;
  try {
    return await createImageBitmap(blob);
  } catch {
    return null;
  }
}

/**
 * Draws the poster.
 *
 * @param input - The look, date and headline.
 * @returns A PNG blob, or `null` when canvas is unavailable.
 * @remarks Waits for Cormorant Garamond with `document.fonts.load` (falling back to the
 * system serif if it is not available) so the headline and watermark use the brand face.
 * Pieces whose image cannot be loaded are skipped, never drawn blank.
 */
export async function renderFlatLay(input: FlatLayInput): Promise<Blob | null> {
  const { pieces, swatches } = posterContent(input.items);
  try {
    await Promise.race([document.fonts.load(`600 64px "Cormorant Garamond"`), new Promise((resolve) => setTimeout(resolve, 1500))]);
  } catch {
    /* Falls back to the system serif. */
  }
  const canvas = document.createElement('canvas');
  canvas.width = POSTER_W;
  canvas.height = POSTER_H;
  const ctx = canvas.getContext('2d');
  if (!ctx) return null;

  ctx.fillStyle = COLORS.canvas;
  ctx.fillRect(0, 0, POSTER_W, POSTER_H);
  ctx.strokeStyle = COLORS.stone;
  ctx.lineWidth = 2;
  ctx.strokeRect(36, 36, POSTER_W - 72, POSTER_H - 72);

  ctx.textAlign = 'center';
  ctx.fillStyle = COLORS.ink;
  ctx.font = `600 84px ${SERIF}`;
  ctx.fillText(input.title, POSTER_W / 2, 170);
  ctx.fillStyle = COLORS.muted;
  ctx.font = `500 24px "Plus Jakarta Sans", system-ui, sans-serif`;
  ctx.fillText(dateStamp(input.day).split('').join(String.fromCharCode(8202)), POSTER_W / 2, 224);

  const area: Rect = { x: 84, y: 270, w: POSTER_W - 168, h: 740 };
  const cells = flatLayLayout(pieces.length, area);
  const bitmaps = await Promise.all(pieces.map((g) => loadBitmap(g.cutout_path)));
  cells.forEach((cell, i) => {
    ctx.fillStyle = COLORS.card;
    ctx.fillRect(cell.x, cell.y, cell.w, cell.h);
    ctx.strokeStyle = COLORS.stone;
    ctx.lineWidth = 1;
    ctx.strokeRect(cell.x + 0.5, cell.y + 0.5, cell.w - 1, cell.h - 1);
    const bitmap = bitmaps[i];
    if (!bitmap) return;
    const fit = fitContain(bitmap.width, bitmap.height, cell, 28);
    ctx.save();
    ctx.shadowColor = 'rgba(28,25,23,0.18)'; // soft contact shadow, as on the app's linen cards
    ctx.shadowBlur = 24;
    ctx.shadowOffsetY = 12;
    ctx.drawImage(bitmap, fit.x, fit.y, fit.w, fit.h);
    ctx.restore();
    bitmap.close();
  });

  const swatchSize = 56;
  const gap = 20;
  const rowW = swatches.length * swatchSize + Math.max(0, swatches.length - 1) * gap;
  swatches.forEach((hex, i) => {
    const x = (POSTER_W - rowW) / 2 + i * (swatchSize + gap);
    ctx.fillStyle = hex;
    ctx.beginPath();
    ctx.arc(x + swatchSize / 2, 1100, swatchSize / 2, 0, Math.PI * 2);
    ctx.fill();
    ctx.strokeStyle = COLORS.stone;
    ctx.lineWidth = 2;
    ctx.stroke();
  });

  ctx.fillStyle = COLORS.brass;
  ctx.fillRect(POSTER_W / 2 - 40, 1222, 80, 2);
  ctx.fillStyle = COLORS.muted;
  ctx.font = `500 26px ${SERIF}`;
  ctx.fillText(WATERMARK_TEXT, POSTER_W / 2, 1272);

  return new Promise((resolve) => canvas.toBlob((blob) => resolve(blob), 'image/png'));
}

/**
 * Shares the poster, or downloads it where sharing files is unsupported.
 *
 * @param blob - The PNG from {@link renderFlatLay}.
 * @param filename - File name, e.g. `kapaat-2026-12-24.png`.
 * @returns `shared` when the share sheet took it, `downloaded` after a download, `cancelled`
 * when the member dismissed the share sheet.
 * @remarks Web Share with files works on Android Chrome and iOS Safari; desktop falls back
 * to a temporary download link.
 */
export async function shareFlatLay(blob: Blob, filename: string): Promise<'shared' | 'downloaded' | 'cancelled'> {
  const file = new File([blob], filename, { type: 'image/png' });
  try {
    if (typeof navigator.canShare === 'function' && navigator.canShare({ files: [file] })) {
      await navigator.share({ files: [file], title: 'Kapaat' });
      return 'shared';
    }
  } catch (error) {
    if (error instanceof DOMException && error.name === 'AbortError') return 'cancelled';
  }
  const url = URL.createObjectURL(blob);
  const link = document.createElement('a');
  link.href = url;
  link.download = filename;
  document.body.append(link);
  link.click();
  link.remove();
  setTimeout(() => URL.revokeObjectURL(url), 10_000);
  return 'downloaded';
}
