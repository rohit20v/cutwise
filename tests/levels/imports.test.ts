import { readdirSync, readFileSync } from 'node:fs';
import { join } from 'node:path';
import { describe, expect, it } from 'vitest';

/**
 * Level data is its own lazy chunk (loadLevels.ts), downloaded right after first paint, so level files
 * may only import light, pure modules. Importing the engine or boolean geometry would pull
 * polygon-clipping (~22 kB gzip) into that download and the startup path of anything that shares it.
 */
const ALLOWED = new Set(['../../geometry/polygon', '../../geometry/types', '../../geometry/transforms', '../levelTypes', '../logShapes', '../place']);
const DIR = join(__dirname, '../../src/game/levels/levels');

describe('level data stays light', () => {
  it.each(readdirSync(DIR).filter((f) => f.endsWith('.ts')))('%s only imports pure helpers', (file) => {
    const src = readFileSync(join(DIR, file), 'utf8');
    const imports = [...src.matchAll(/from '([^']+)'/g)].map((m) => m[1]);
    expect(imports.filter((i) => !ALLOWED.has(i))).toEqual([]);
  });

  it('the shared placement helper (place.ts) is pure too', () => {
    const src = readFileSync(join(DIR, '../place.ts'), 'utf8');
    const imports = [...src.matchAll(/from '([^']+)'/g)].map((m) => m[1]);
    expect(imports.filter((i) => !['../geometry/transforms', '../geometry/types', './levelTypes'].includes(i))).toEqual([]);
  });
});
