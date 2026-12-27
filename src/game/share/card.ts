/**
 * Draws the shareable result card on a plain 2D canvas (no Pixi). Colours come from the active
 * theme (CSS custom properties + boardTheme) so the card matches what the player sees.
 */
import { boardTheme } from '../themes/themes';
import { transformPolygon, type Transform } from '../geometry/transforms';
import type { Point, Polygon } from '../geometry/types';
import type { LevelResult } from '../engine/scoring';
import type { Material } from '../levels/levelTypes';
import { boundsOf, CARD_H, CARD_W, fitRect, percent, type Rect } from './layout';

export interface CardPiece {
  shape: Polygon;
  transform: Transform;
  material: Material;
}

export interface CardInfo {
  /** "Level 12" etc. */
  label: string;
  levelName: string;
  target: Polygon[];
  pieces: CardPiece[];
  result: LevelResult;
  /** Equipped title, shown under the level label. */
  title?: string;
}

const FONT = "'Archivo Variable', Archivo, system-ui, -apple-system, 'Segoe UI', sans-serif";
const M = 72;

const WOOD: Record<Material, { fill: string; grain: string }> = {
  oak: { fill: '#b98650', grain: '#8a5d30' },
  walnut: { fill: '#80563a', grain: '#53341f' },
  pine: { fill: '#d6b57c', grain: '#a98249' },
  log: { fill: '#c9a46c', grain: '#8f6a38' },
};

const hex = (n: number) => `#${n.toString(16).padStart(6, '0')}`;

interface Colors {
  bg: string;
  bg2: string;
  text: string;
  text2: string;
  line: string;
  lineStrong: string;
  accent: string;
}

function readColors(): Colors {
  const cs = getComputedStyle(document.documentElement);
  const v = (name: string, fallback: string) => cs.getPropertyValue(name).trim() || fallback;
  return {
    bg: v('--bg', '#1d1e1b'),
    bg2: v('--bg-2', '#262723'),
    text: v('--text', '#f3efe6'),
    text2: v('--text-2', '#c9c4b8'),
    line: v('--line', 'rgba(255,255,255,0.12)'),
    lineStrong: v('--line-strong', 'rgba(255,255,255,0.24)'),
    accent: v('--accent', '#d98245'),
  };
}

type Ctx = CanvasRenderingContext2D | OffscreenCanvasRenderingContext2D;

function path(ctx: Ctx, poly: readonly Point[], map: (p: Point) => Point) {
  ctx.beginPath();
  poly.forEach((p, i) => {
    const [x, y] = map(p);
    if (i === 0) ctx.moveTo(x, y);
    else ctx.lineTo(x, y);
  });
  ctx.closePath();
}

function roundRect(ctx: Ctx, r: Rect, rad: number) {
  ctx.beginPath();
  ctx.roundRect(r.x, r.y, r.w, r.h, rad);
}

function text(ctx: Ctx, s: string, x: number, y: number, size: number, weight: number, color: string, align: CanvasTextAlign = 'left', spacing = 0) {
  ctx.font = `${weight} ${size}px ${FONT}`;
  ctx.fillStyle = color;
  ctx.textAlign = align;
  ctx.textBaseline = 'alphabetic';
  if ('letterSpacing' in ctx) ctx.letterSpacing = `${spacing}px`;
  ctx.fillText(s, x, y);
  if ('letterSpacing' in ctx) ctx.letterSpacing = '0px';
}

function star(ctx: Ctx, cx: number, cy: number, R: number, filled: boolean, c: Colors) {
  const r = R * 0.46;
  ctx.beginPath();
  for (let i = 0; i < 10; i++) {
    const a = -Math.PI / 2 + (i * Math.PI) / 5;
    const rr = i % 2 ? r : R;
    const x = cx + rr * Math.cos(a);
    const y = cy + rr * Math.sin(a);
    if (i === 0) ctx.moveTo(x, y);
    else ctx.lineTo(x, y);
  }
  ctx.closePath();
  ctx.lineJoin = 'round';
  if (filled) {
    ctx.fillStyle = c.accent;
    ctx.fill();
  } else {
    ctx.strokeStyle = c.lineStrong;
    ctx.lineWidth = 5;
    ctx.stroke();
  }
}

/** Brass "−1" saw-tooth token, same design as the in-app Medal. */
function medal(ctx: Ctx, cx: number, cy: number, R: number) {
  const k = R / 31;
  const teeth = 16;
  ctx.beginPath();
  for (let i = 0; i < teeth; i++) {
    const pt = (r: number, t: number): [number, number] => [cx + r * k * Math.cos(t), cy + r * k * Math.sin(t)];
    const a = (i / teeth) * Math.PI * 2;
    const b = ((i + 0.5) / teeth) * Math.PI * 2;
    const e = ((i + 1) / teeth) * Math.PI * 2;
    const [ax, ay] = pt(27, a);
    if (i === 0) ctx.moveTo(ax, ay);
    else ctx.lineTo(ax, ay);
    ctx.lineTo(...pt(31, b));
    ctx.lineTo(...pt(27, e));
  }
  ctx.closePath();
  const g = ctx.createLinearGradient(cx - R, cy - R, cx + R, cy + R);
  g.addColorStop(0, '#E8B27A');
  g.addColorStop(0.55, '#D98245');
  g.addColorStop(1, '#9A5426');
  ctx.fillStyle = g;
  ctx.fill();
  ctx.lineWidth = 2;
  ctx.strokeStyle = '#6E4A31';
  ctx.stroke();
  ctx.beginPath();
  ctx.arc(cx, cy, 22 * k, 0, Math.PI * 2);
  ctx.fillStyle = '#2C2D29';
  ctx.fill();
  ctx.lineWidth = 2 * k;
  ctx.strokeStyle = '#C8A274';
  ctx.stroke();
  text(ctx, '−1', cx, cy + 7 * k, 20 * k, 800, '#E8B27A', 'center');
}

/** Flat wood with faint grain lines drawn in the piece's own frame so they follow its rotation. */
function drawPiece(ctx: Ctx, p: CardPiece, map: (q: Point) => Point, scale: number, ox: number, oy: number) {
  const wood = WOOD[p.material] ?? WOOD.oak;
  const world = transformPolygon(p.transform, p.shape);
  path(ctx, world, map);
  ctx.fillStyle = wood.fill;
  ctx.fill();

  ctx.save();
  path(ctx, world, map);
  ctx.clip();
  const t = p.transform;
  const rad = (t.rot * Math.PI) / 180;
  const c = Math.cos(rad);
  const s = Math.sin(rad);
  ctx.setTransform(scale * (t.flip ? -c : c), scale * (t.flip ? -s : s), -scale * s, scale * c, ox + t.tx * scale, oy + t.ty * scale);
  const b = boundsOf([p.shape]);
  if (b) {
    ctx.strokeStyle = wood.grain;
    ctx.lineWidth = 1.4 / scale;
    let i = 0;
    for (let y = b.y + 0.2; y < b.y + b.h; y += 0.28, i++) {
      ctx.globalAlpha = 0.1 + ((i * 37) % 7) * 0.025;
      ctx.beginPath();
      ctx.moveTo(b.x - 0.1, y);
      ctx.lineTo(b.x + b.w + 0.1, y + Math.sin(i * 1.7) * 0.05);
      ctx.stroke();
    }
  }
  ctx.restore();

  path(ctx, world, map);
  ctx.lineWidth = 3;
  ctx.lineJoin = 'round';
  ctx.strokeStyle = 'rgba(26,17,10,0.75)';
  ctx.stroke();
}

export function drawCard(ctx: Ctx, info: CardInfo): void {
  const c = readColors();
  const bt = boardTheme();
  const r = info.result;

  ctx.setTransform(1, 0, 0, 1, 0, 0);
  ctx.fillStyle = c.bg;
  ctx.fillRect(0, 0, CARD_W, CARD_H);

  // Header: wordmark left, level label right.
  text(ctx, 'CUTWISE', M, M + 44, 52, 800, c.text, 'left', 6);
  ctx.fillStyle = c.accent;
  ctx.fillRect(M, M + 62, 56, 6);
  text(ctx, info.label, CARD_W - M, M + 44, 40, 700, c.text2, 'right');
  if (info.title) text(ctx, info.title, CARD_W - M, M + 90, 30, 600, c.text2, 'right');

  text(ctx, info.levelName, M, 270, 76, 800, c.text, 'left', -1);

  // Board panel.
  const panel: Rect = { x: M, y: 320, w: CARD_W - M * 2, h: 620 };
  roundRect(ctx, panel, 28);
  ctx.fillStyle = hex(bt.surface);
  ctx.fill();
  ctx.save();
  roundRect(ctx, panel, 28);
  ctx.clip();
  // Dot grid, like the workbench.
  ctx.fillStyle = hex(bt.grid);
  ctx.globalAlpha = Math.min(0.5, 0.1 * bt.gridAlpha);
  for (let x = panel.x + 36; x < panel.x + panel.w; x += 54) for (let y = panel.y + 36; y < panel.y + panel.h; y += 54) ctx.fillRect(x - 1.5, y - 1.5, 3, 3);
  ctx.globalAlpha = 1;

  // Frame the solved target: only pieces touching it are shown (offcuts are the "waste" stat).
  const tb = boundsOf(info.target);
  const overlaps = (r: Rect | null) => !!r && !!tb && r.x < tb.x + tb.w && tb.x < r.x + r.w && r.y < tb.y + tb.h && tb.y < r.y + r.h;
  const shown = info.pieces.filter((p) => overlaps(boundsOf([transformPolygon(p.transform, p.shape)])));
  const bounds = boundsOf([...info.target, ...shown.map((p) => transformPolygon(p.transform, p.shape))]);
  if (bounds) {
    const { scale, ox, oy } = fitRect(bounds, panel, 70, 140);
    const map = (p: Point): Point => [ox + p[0] * scale, oy + p[1] * scale];
    // Target silhouette.
    for (const poly of info.target) {
      path(ctx, poly, map);
      ctx.fillStyle = hex(bt.targetFill);
      ctx.fill();
    }
    for (const p of shown) drawPiece(ctx, p, map, scale, ox, oy);
    ctx.setLineDash([14, 10]);
    ctx.lineWidth = 3;
    ctx.strokeStyle = hex(bt.targetLine);
    ctx.globalAlpha = 0.85;
    for (const poly of info.target) {
      path(ctx, poly, map);
      ctx.stroke();
    }
    ctx.setLineDash([]);
    ctx.globalAlpha = 1;
  }
  ctx.restore();

  // Stars (and medal on the right when under par).
  const sy = 1022;
  for (let i = 0; i < 3; i++) star(ctx, M + 46 + i * 104, sy, 46, i < r.stars, c);
  if (r.underPar) {
    medal(ctx, CARD_W - M - 56, sy - 2, 56);
    text(ctx, 'Under par', CARD_W - M - 128, sy + 14, 38, 700, c.text, 'right');
  } else {
    text(ctx, `Score ${r.score}`, CARD_W - M, sy + 14, 38, 700, c.text, 'right');
  }

  // Stats row.
  const top = 1104;
  ctx.fillStyle = c.line;
  ctx.fillRect(M, top, CARD_W - M * 2, 3);
  const colW = (CARD_W - M * 2) / 3;
  const stats: [string, string, string][] = [
    [String(r.cuts), ` / ${r.parCuts}`, 'Cuts, par'],
    [percent(r.wastePct), '', 'Waste'],
    [percent(r.efficiency), '', 'Wood used'],
  ];
  stats.forEach(([big, small, label], i) => {
    const x = M + i * colW;
    text(ctx, big, x, top + 84, 76, 800, c.text);
    if (small) {
      const w = ctx.measureText(big).width;
      text(ctx, small, x + w, top + 84, 44, 600, c.text2);
    }
    text(ctx, label, x, top + 128, 28, 600, c.text2);
  });

  text(ctx, 'Cut smart. Waste less.', CARD_W / 2, CARD_H - 46, 30, 700, c.text2, 'center', 1);
}

async function loadFonts() {
  try {
    await Promise.all([document.fonts.load(`800 40px ${FONT}`), document.fonts.load(`600 40px ${FONT}`)]);
  } catch {
    /* fall back to system-ui */
  }
}

/** Renders the card to a PNG blob (1080×1350). */
export async function renderCard(info: CardInfo): Promise<Blob> {
  await loadFonts();
  if (typeof OffscreenCanvas !== 'undefined') {
    const canvas = new OffscreenCanvas(CARD_W, CARD_H);
    const ctx = canvas.getContext('2d');
    if (ctx) {
      drawCard(ctx, info);
      return canvas.convertToBlob({ type: 'image/png' });
    }
  }
  const canvas = document.createElement('canvas');
  canvas.width = CARD_W;
  canvas.height = CARD_H;
  const ctx = canvas.getContext('2d');
  if (!ctx) throw new Error('2D canvas unavailable');
  drawCard(ctx, info);
  return new Promise((resolve, reject) => canvas.toBlob((b) => (b ? resolve(b) : reject(new Error('PNG encode failed'))), 'image/png'));
}
