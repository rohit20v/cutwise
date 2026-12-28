import { describe, expect, it } from 'vitest';
import { GameEngine } from '../../src/game/engine/GameEngine';
import { getLevel } from '../../src/game/levels/levelRegistry';

const level = getLevel('slant')!;
const cut = level.solution.find((s) => s.type === 'cut') as { type: 'cut'; from: [number, number]; to: [number, number] };

/** An engine allowing `n` undos with one cut made. */
const make = (n: number | null) => {
  const e = new GameEngine(level);
  e.setUndoAllowance(n);
  expect(e.tryCut(cut.from, cut.to).ok).toBe(true);
  return e;
};

describe('limited undos', () => {
  it('is unlimited by default', () => {
    const e = make(null);
    for (let i = 0; i < 5; i++) {
      expect(e.undo()).toBe('undone');
      e.redo();
    }
    expect(e.undosLeft).toBeNull();
  });

  it('allows the allowance, then refuses without changing anything', () => {
    const e = make(2);
    expect(e.undo()).toBe('undone');
    e.redo();
    expect(e.undo()).toBe('undone');
    e.redo();
    expect(e.undosLeft).toBe(0);
    const log = [...e.actionLog];
    const cuts = e.cuts;
    expect(e.undo()).toBe('limit');
    expect(e.cuts).toBe(cuts);
    expect(e.actionLog).toEqual(log);
    expect(e.stats.undos).toBe(2);
    expect(e.getSummary().undosLeft).toBe(0);
  });

  it('redo is free and undoing nothing does not consume', () => {
    const e = new GameEngine(level);
    e.setUndoAllowance(1);
    expect(e.undo()).toBe('nothing');
    expect(e.undosLeft).toBe(1);
    e.tryCut(cut.from, cut.to);
    e.undo();
    expect(e.undosLeft).toBe(0);
    e.redo();
    expect(e.undosLeft).toBe(0);
  });

  it('grantUndo adds one; restart resets to the base allowance', () => {
    const e = make(2);
    e.undo();
    e.redo();
    e.undo();
    e.redo();
    e.grantUndo();
    expect(e.undosLeft).toBe(1);
    expect(e.undo()).toBe('undone');
    expect(e.undosLeft).toBe(0);
    e.restart();
    expect(e.undosLeft).toBe(2);
    expect(e.stats.undos).toBe(0);
  });
});
