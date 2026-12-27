/** Earnable titles shown as a nameplate (Home, share card). Derived from achievements, chapters, stamps and rank. */
import { rankForXp } from './rank';
import type { MetaState } from './state';

export interface TitleDef {
  id: string;
  name: string;
  /** How to earn it (shown while locked). */
  how: string;
  test: (meta: MetaState) => boolean;
}

const ach = (id: string) => (m: MetaState) => id in m.achievements;

export const TITLES: readonly TitleDef[] = [
  { id: 'boss-breaker', name: 'Boss Breaker', how: 'Beat the boss plank of 5 chapters.', test: (m) => m.chapters.length >= 5 },
  { id: 'stamp-collector', name: 'Stamp Collector', how: 'Earn 10 Master Craftsman stamps.', test: (m) => m.stamps.length >= 10 },
  { id: 'master-craftsman', name: 'Master Craftsman', how: 'Earn 50 Master Craftsman stamps.', test: (m) => m.stamps.length >= 50 },
  { id: 'zero-waste-zealot', name: 'Zero-Waste Zealot', how: 'Finish 10 levels with zero waste.', test: ach('zero-waste-10') },
  { id: 'penny-pincher', name: 'Penny Pincher', how: 'Solve 10 levels in fewer cuts than par.', test: ach('under-par-10') },
  { id: 'quick-draw', name: 'Quick Draw', how: 'Earn 3 stars in under 30 seconds.', test: ach('swift') },
  { id: 'hot-hand', name: 'Hot Hand', how: 'Earn 3 stars on 10 levels in a row.', test: ach('streak-10') },
  { id: 'custom-orders', name: 'Customer’s Pick', how: 'Finish the Custom Orders chapter.', test: ach('chapter-orders') },
  { id: 'lathe-whisperer', name: 'Lathe Whisperer', how: 'Finish The Lathe chapter.', test: ach('chapter-lathe') },
  { id: 'mirror-mage', name: 'Mirror Mage', how: 'Finish the Mirror Shop chapter.', test: ach('chapter-mirror') },
  { id: 'night-owl', name: 'Night Owl', how: 'Finish the Night Shift chapter.', test: ach('chapter-nightshift') },
  { id: 'line-runner', name: 'Line Runner', how: 'Finish the Conveyor Line chapter.', test: ach('chapter-conveyor') },
  { id: 'warp-tamer', name: 'Warp Tamer', how: 'Finish the Warped Wood chapter.', test: ach('chapter-warped') },
  { id: 'dovetail-demon', name: 'Dovetail Demon', how: 'Finish the Dovetail Dojo chapter.', test: ach('chapter-dovetail') },
  { id: 'lumber-baron', name: 'Lumber Baron', how: 'Own every wood species in the shop.', test: ach('collector-all') },
  { id: 'contractor', name: 'Dependable Contractor', how: 'Complete 10 commissions.', test: ach('commission-10') },
  { id: 'master-joiner', name: 'Master Joiner', how: 'Reach workshop rank 15.', test: (m) => rankForXp(m.xp) >= 15 },
];

export const titleById = (id: string): TitleDef | undefined => TITLES.find((t) => t.id === id);

export const titleUnlocked = (meta: MetaState, id: string): boolean => !!titleById(id)?.test(meta);

/** The equipped title's name, or '' when none is equipped or it is not (or no longer) unlocked. */
export function equippedTitleName(meta: MetaState): string {
  const t = titleById(meta.title);
  return t && t.test(meta) ? t.name : '';
}
