import { readFileSync } from 'node:fs';
import { describe, expect, it } from 'vitest';
import { THEME_ITEMS } from '../../src/game/themes/items';
import { boardTheme } from '../../src/game/themes/themes';

/** WCAG 2.2 AA: text 4.5:1, UI boundaries / focus indicators 3:1. Tokens are read from the real CSS. */
type Rgba = [number, number, number, number];
type Tokens = Record<string, string>;

const css = (f: string) => readFileSync(new URL(`../../src/styles/${f}`, import.meta.url), 'utf8');

function declarations(block: string): Tokens {
  const out: Tokens = {};
  for (const m of block.replace(/\/\*[^]*?\*\//g, '').matchAll(/(--[\w-]+):\s*([^;]+?)\s*;/g)) out[m[1]] = m[2];
  return out;
}

const root = declarations(/:root \{([^}]*)\}/.exec(css('global.css'))![1]);
const themesCss = css('themes.css');
const ids = THEME_ITEMS.map((i) => (i.slot === 'theme' ? i.theme : ''));

function tokensFor(id: string): Tokens {
  if (id === 'workshop') return root;
  const m = new RegExp(`:root\\[data-theme='${id}'\\],\\s*\\[data-theme-swatch='${id}'\\] \\{([^}]*)\\}`).exec(themesCss);
  if (!m) throw new Error(`no token block for theme ${id}`);
  return { ...root, ...declarations(m[1]) };
}

function parse(v: string): Rgba {
  const hex = /^#([0-9a-f]{6})$/i.exec(v);
  if (hex) return [0, 2, 4].map((i) => parseInt(hex[1].slice(i, i + 2), 16)).concat(1) as Rgba;
  const m = /^rgba?\(([^)]+)\)$/.exec(v);
  if (!m) throw new Error(`unparsable colour: ${v}`);
  const [r, g, b, a = 1] = m[1].split(',').map(Number);
  return [r, g, b, a];
}

const over = (top: Rgba, base: Rgba): Rgba => [0, 1, 2].map((i) => top[i] * top[3] + base[i] * (1 - top[3])).concat(1) as Rgba;

function luminance([r, g, b]: Rgba): number {
  const [R, G, B] = [r, g, b].map((c) => {
    const s = c / 255;
    return s <= 0.03928 ? s / 12.92 : ((s + 0.055) / 1.055) ** 2.4;
  });
  return 0.2126 * R + 0.7152 * G + 0.0722 * B;
}

function ratio(a: Rgba, b: Rgba): number {
  const [hi, lo] = [luminance(a), luminance(b)].sort((x, y) => y - x);
  return (hi + 0.05) / (lo + 0.05);
}

const hexNum = (n: number): Rgba => [(n >> 16) & 255, (n >> 8) & 255, n & 255, 1];

describe.each(ids)('theme %s', (id) => {
  const t = tokensFor(id);
  const c = (name: string) => parse(t[name]);
  const surfaces = ['--bg', '--bg-2', '--bg-3'];
  const check = (fg: Rgba, bg: Rgba, min: number, label: string) => expect(ratio(fg, bg), label).toBeGreaterThanOrEqual(min);

  it('body and secondary text reach 4.5:1 on every surface', () => {
    for (const bg of surfaces) {
      check(c('--text'), c(bg), 4.5, `text on ${bg}`);
      check(c('--text-2'), c(bg), 4.5, `text-2 on ${bg}`);
    }
    // --bg-3 is a control fill (switch track, badge), never a ground for tertiary text.
    for (const bg of surfaces.slice(0, 2)) check(c('--text-3'), c(bg), 4.5, `text-3 on ${bg}`);
  });

  it('status and accent text reach 4.5:1 on their backgrounds', () => {
    for (const bg of ['--bg', '--bg-2']) {
      const base = c(bg);
      check(c('--success'), base, 4.5, `success on ${bg}`);
      check(c('--warn'), base, 4.5, `warn on ${bg}`);
      check(c('--danger-text'), over(c('--danger-soft'), base), 4.5, `danger on ${bg}`);
      check(c('--accent-text'), over(c('--accent-soft'), base), 4.5, `accent-text on ${bg}`);
    }
    check(c('--accent-text'), c('--bg'), 4.5, 'accent-text on bg');
    check(c('--on-accent'), c('--accent'), 4.5, 'on-accent on accent');
    check(c('--on-accent'), c('--accent-press'), 4.5, 'on-accent on accent-press');
  });

  it('UI boundaries, focus rings and the wordmark reach 3:1', () => {
    for (const bg of surfaces.slice(0, 2)) {
      check(c('--ui-edge'), c(bg), 3, `ui-edge on ${bg}`);
      check(c('--accent'), c(bg), 3, `accent (focus ring) on ${bg}`);
    }
    check(c('--oak'), c('--bg'), 3, 'wordmark oak on bg');
  });

  it('board: wood, target line and accent separate from the surface', () => {
    const b = boardTheme(id);
    check(hexNum(0xc8a274), hexNum(b.surface), 3, 'wood vs surface');
    check(hexNum(b.targetLine), hexNum(b.targetFill), 7, 'target line vs fill');
    check(hexNum(b.targetFill), hexNum(b.surface), 1.2, 'target fill vs surface');
    check(hexNum(b.accent), hexNum(b.surface), 3, 'accent vs surface');
    check(hexNum(b.select), hexNum(b.surface), 3, 'selection vs surface');
  });
});

describe('theme catalogue', () => {
  it('has the six themes, one free, unique ids', () => {
    expect(ids).toEqual(['workshop', 'nordic', 'forest', 'kyoto', 'inkpop', 'arcade']);
    expect(THEME_ITEMS.filter((i) => i.price === 0).map((i) => i.id)).toEqual(['workshop']);
  });
});
