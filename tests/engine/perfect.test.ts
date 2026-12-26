import { describe, expect, it } from 'vitest';
import { GameEngine } from '../../src/game/engine/GameEngine';
import type { EngineEvent } from '../../src/game/engine/GameState';
import { getLevel } from '../../src/game/levels/levelRegistry';

function cutEvents(levelId: string, cuts: [[number, number], [number, number]][]) {
  const engine = new GameEngine(getLevel(levelId)!);
  const events: Extract<EngineEvent, { type: 'cut' }>[] = [];
  engine.onEvent((e) => e.type === 'cut' && events.push(e));
  for (const [a, b] of cuts) engine.tryCut(a, b);
  return { engine, events };
}

describe('perfect cuts and combos', () => {
  it('flags a cut on the solution line as perfect', () => {
    const { events, engine } = cutEvents('first-cut', [[[6, 12], [6, 16]]]);
    expect(events[0].perfect).toBe(true);
    expect(events[0].combo).toBe(1);
    expect(engine.stats.perfectCuts).toBe(1);
  });

  it('flags an off-solution cut as imperfect and resets the combo', () => {
    const { events, engine } = cutEvents('three-strips', [
      [[4.5, 13], [4.5, 17]],
      [[9, 13], [9, 17]],
    ]);
    expect(events.map((e) => e.perfect)).toEqual([true, false]);
    expect(events[1].combo).toBe(0);
    expect(engine.stats.maxCombo).toBe(1);
  });

  it('builds a combo over consecutive perfect cuts', () => {
    const { events } = cutEvents('three-strips', [
      [[4.5, 13], [4.5, 17]],
      [[7.5, 13], [7.5, 17]],
    ]);
    expect(events.map((e) => e.combo)).toEqual([1, 2]);
  });

  it('reports fill progress for music intensity', () => {
    const engine = new GameEngine(getLevel('first-cut')!);
    expect(engine.fitProgress).toBe(0);
  });
});
