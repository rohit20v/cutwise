/**
 * Achievement ids, kept apart from the definitions (achievements.ts) so the saved-state sanitiser
 * does not pull the level registry's predicates into the initial bundle. Unit-tested against
 * ACHIEVEMENTS so the two cannot drift.
 */
export const ACHIEVEMENT_IDS: readonly string[] = [
  'first-cut',
  'first-under-par',
  'under-par-10',
  'zero-waste-10',
  'dead-straight',
  'combo-10',
  'swift',
  'chapter-apprentice',
  'chapter-journeyman',
  'chapter-breather',
  'chapter-craftsman',
  'chapter-master',
  'unaided',
  'round-logs',
  'clears-25',
  'streak-5',
  'streak-10',
  'rank-5',
  'rank-10',
  'collector-3',
  'collector-all',
  'commission-10',
  'hoard-500',
];
