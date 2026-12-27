/** My Workshop: the pieces that fill the scene, and the read-only rules that earn them. */
import { rankForXp, RANK_TITLES } from '../../../game/meta/rank';
import { CHAPTERS } from '../../../game/levels/levelTypes';
import type { MetaState } from '../../../game/meta/state';
import { isRecord, loadJson, saveJson } from '../../../game/util/sanitize';

export interface DecorItem {
  id: string;
  name: string;
  /** What to do to earn it ("Complete Chapter 3"). */
  hint: string;
  /** What it is once placed. */
  placed: string;
  group: 'chapter' | 'extra' | 'rank';
  test: (meta: MetaState) => boolean;
}

const ART: readonly [id: string, name: string, placed: string][] = [
  ['workbench', 'Workbench', 'A solid bench with a vise'],
  ['shelf', 'Jointed shelf', 'Finger joints at every corner'],
  ['stool', 'Stool', 'Splayed legs, a round-over seat'],
  ['cabinet', 'Cabinet', 'Panelled doors'],
  ['toolwall', 'Tool wall', 'Jigsaw, chisel and glue on pegs'],
  ['rack', 'Timber rack', 'Boards stacked to season'],
  ['parcels', 'Order parcels', 'Jobs boxed up for customers'],
  ['lathe', 'Lathe', 'With two turned bowls'],
  ['mirror', 'Mirror', 'Every cut happens twice'],
  ['lamp', 'Night lamp', 'One lamp over the bench'],
  ['conveyor', 'Conveyor and crates', 'Crates rolling by'],
  ['warped', 'Warped plank', 'Hung as art'],
  ['chest', 'Dovetail chest', 'Joints that lock together'],
];

const chapterItems: DecorItem[] = CHAPTERS.map((c, i) => ({
  id: ART[i][0],
  name: ART[i][1],
  hint: `Complete Chapter ${i + 1}`,
  placed: `${ART[i][2]} · ${c.title}`,
  group: 'chapter',
  test: (m) => m.chapters.includes(c.id) || `chapter-${c.id}` in m.achievements,
}));

const ach = (id: string, art: string, name: string, hint: string, placed: string): DecorItem => ({
  id: art,
  name,
  hint,
  placed,
  group: 'extra',
  test: (m) => id in m.achievements,
});

const extraItems: DecorItem[] = [
  ach('first-cut', 'square', 'Try square', 'Complete your first level', 'Hung by the first cut'),
  ach('zero-waste-10', 'broom', 'Shop broom', 'Finish 10 levels with zero waste', 'Nothing left to sweep'),
  ach('collector-3', 'samples', 'Wood samples', 'Own 3 wood species', 'Offcuts from your own lumber'),
  ach('streak-10', 'rosette', 'Rosette', 'Earn 3 stars on 10 levels in a row', 'Pinned for a ten-level streak'),
  ach('hoard-500', 'jar', 'Chip jar', 'Earn 500 wood chips in total', 'Wood chips, saved up'),
];

export const CERT_RANKS = [3, 7, 12, 18] as const;

const certItems: DecorItem[] = CERT_RANKS.map((r, i) => ({
  id: `cert${i + 1}`,
  name: `Certificate: ${RANK_TITLES[r - 1]}`,
  hint: `Reach rank ${r}`,
  placed: `Framed at rank ${r}`,
  group: 'rank',
  test: (m) => rankForXp(m.xp) >= r,
}));

export const DECOR: readonly DecorItem[] = [...chapterItems, ...extraItems, ...certItems];
export const DECOR_IDS: ReadonlySet<string> = new Set(DECOR.map((d) => d.id));

export const earnedIds = (meta: MetaState): string[] => DECOR.filter((d) => d.test(meta)).map((d) => d.id);

/* ------------------------------------------------------------------ seen store */

export const DECOR_SEEN_KEY = 'cutwise.decor.seen.v1';

/** Ids the player has already seen placed. Untrusted: unknown ids dropped, size bounded. */
export function sanitizeSeen(raw: unknown): string[] {
  if (!isRecord(raw) || !Array.isArray(raw.ids)) return [];
  const out = new Set<string>();
  for (const v of raw.ids.slice(0, 128)) if (typeof v === 'string' && DECOR_IDS.has(v)) out.add(v);
  return [...out];
}

export const loadSeen = (): string[] => sanitizeSeen(loadJson(DECOR_SEEN_KEY, 4096));
export const saveSeen = (ids: readonly string[]): boolean => saveJson(DECOR_SEEN_KEY, { v: 1, ids }, 4096);

/** Back-to-front paint order of the scene (art lives in decorArt.tsx). */
export const DRAW_ORDER = [
  'lamp', 'cert1', 'cert2', 'cert3', 'cert4', 'toolwall', 'mirror', 'warped', 'shelf', 'rack', 'broom', 'square', 'rosette', 'samples',
  'cabinet', 'workbench', 'jar', 'stool', 'chest', 'parcels', 'lathe', 'conveyor',
] as const;
