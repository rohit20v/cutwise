import { describe, expect, it } from 'vitest';
import { attemptOf, attemptRng, CRATE_SALT, settle, shieldSaves } from '../../src/game/boosters/attempt';
import { boostBlockedReason, boostWeights, nextLaserCut, pickBooster, xrayPolygons, type BoostContext } from '../../src/game/boosters/boosters';
import { GameEngine } from '../../src/game/engine/GameEngine';
import { findPieceByPlankPoint, placeByAnchor, worldPolygon } from '../../src/game/engine/rules';
import { solutionCutChords } from '../../src/game/engine/solutionRunner';
import { getLevel } from '../../src/game/levels/levelRegistry';

const ctx = (over: Partial<BoostContext> = {}): BoostContext => ({ cuts: 0, parCuts: 3, laser: true, xray: true, paysFull: true, campaign: true, conveyor: false, ...over });

describe('mode and mechanic restrictions', () => {
  it('Par Shield is only offered in the campaign', () => {
    expect(boostWeights(ctx({ campaign: false, cuts: 3 })).shield).toBe(0);
    expect(boostBlockedReason('shield', ctx({ campaign: false }))).toMatch(/campaign/);
    expect(boostBlockedReason('shield', ctx())).toBeNull();
    expect(pickBooster(ctx({ campaign: false, laser: false, xray: false, paysFull: false, cuts: 3 }), 0.5)).toBeNull();
  });
  it('Laser Guide is not offered on conveyor levels', () => {
    expect(boostWeights(ctx({ conveyor: true })).laser).toBe(0);
    expect(boostBlockedReason('laser', ctx({ conveyor: true }))).toMatch(/conveyor/i);
    expect(boostBlockedReason('laser', ctx())).toBeNull();
    for (let i = 0; i < 100; i++) expect(pickBooster(ctx({ conveyor: true }), i / 100)).not.toBe('laser');
  });
});

describe('contextual weighting', () => {
  it('never offers Laser or X-Ray when they cannot show anything', () => {
    const w = boostWeights(ctx({ laser: false, xray: false }));
    expect(w.laser).toBe(0);
    expect(w.xray).toBe(0);
  });

  it('Par Shield matters near par and is pointless two or more cuts over', () => {
    expect(boostWeights(ctx({ cuts: 0 })).shield).toBe(1);
    expect(boostWeights(ctx({ cuts: 2 })).shield).toBe(2);
    expect(boostWeights(ctx({ cuts: 3 })).shield).toBe(3);
    expect(boostWeights(ctx({ cuts: 4 })).shield).toBe(3);
    expect(boostWeights(ctx({ cuts: 5 })).shield).toBe(0);
  });

  it('Golden Saw only when the level pays full chips and XP', () => {
    expect(boostWeights(ctx({ paysFull: false })).golden).toBe(0);
    expect(boostWeights(ctx()).golden).toBeGreaterThan(0);
  });

  it('X-Ray is favoured once cutting has started', () => {
    expect(boostWeights(ctx({ cuts: 2 })).xray).toBeGreaterThan(boostWeights(ctx({ cuts: 0 })).xray);
  });

  it('picks only useful boosters, follows the weights, and is deterministic', () => {
    const c = ctx({ laser: false, xray: false, paysFull: false, cuts: 9 });
    expect(pickBooster(c, 0.5)).toBeNull();
    const only = ctx({ laser: false, xray: false, paysFull: false, cuts: 3 });
    for (const r of [0, 0.3, 0.99]) expect(pickBooster(only, r)).toBe('shield');
    const seen = new Set<string | null>();
    for (let i = 0; i < 200; i++) seen.add(pickBooster(ctx({ cuts: 1 }), i / 200));
    expect([...seen].sort()).toEqual(['golden', 'laser', 'shield', 'xray']);
    expect(pickBooster(ctx(), 0.42)).toBe(pickBooster(ctx(), 0.42));
  });
});

describe('Laser Guide', () => {
  const level = getLevel('three-strips')!;
  const chords = solutionCutChords(level);

  it('points at the first solution cut on a fresh plank', () => {
    const e = new GameEngine(level);
    const cut = nextLaserCut(level, e.pieces, chords)!;
    expect(chords.flat()).toContainEqual(cut.chord);
    expect(cut.seg).toEqual([cut.chord[0], cut.chord[1]]);
  });

  it('moves on to the next cut once that cut is made, and ends after the last', () => {
    const e = new GameEngine(level);
    const seen: string[] = [];
    for (let i = 0; i < 10; i++) {
      const next = nextLaserCut(level, e.pieces, chords);
      if (!next) break;
      seen.push(JSON.stringify(next.chord));
      expect(e.tryCut(next.seg[0], next.seg[1]).ok).toBe(true);
    }
    expect(new Set(seen).size).toBe(seen.length);
    expect(seen.length).toBe(chords.flat().length);
    expect(nextLaserCut(level, e.pieces, chords)).toBeNull();
  });

  it('keeps pointing at the same cut after a wrong cut elsewhere', () => {
    const e = new GameEngine(level);
    const before = nextLaserCut(level, e.pieces, chords)!;
    expect(e.tryCut([3, 13], [3, 17]).ok).toBe(true); // not a solution line
    expect(nextLaserCut(level, e.pieces, chords)!.chord).toEqual(before.chord);
  });
});

describe('X-Ray', () => {
  it('returns the solution pieces in board coordinates', () => {
    const level = getLevel('first-cut')!;
    const polys = xrayPolygons(level);
    expect(polys.length).toBe(2);
    const e = new GameEngine(level);
    for (const s of level.solution) {
      if (s.type === 'cut') e.tryCut(s.from, s.to);
      else if (s.type === 'move') e.commitTransform(findPieceByPlankPoint(e.pieces, s.pick)!.id, placeByAnchor(s.rotate ?? 0, s.anchor, s.to, s.flip), 0, { snapRotation: false });
    }
    expect(polys).toEqual(e.pieces.map((p) => worldPolygon(p)));
  });
});

describe('attempt + Par Shield', () => {
  function solved(levelId: string): GameEngine {
    const level = getLevel(levelId)!;
    const e = new GameEngine(level);
    for (const s of level.solution) {
      if (s.type === 'cut') e.tryCut(s.from, s.to);
      else if (s.type === 'move') e.commitTransform(findPieceByPlankPoint(e.pieces, s.pick)!.id, placeByAnchor(s.rotate ?? 0, s.anchor, s.to, s.flip), 0, { snapRotation: false });
    }
    expect(e.solved).toBe(true);
    return e;
  }
  /** The same solved engine, reporting one cut more than par (stars as the engine would score them). */
  const overPar = (e: GameEngine, extra: number) =>
    Object.assign(Object.create(e) as GameEngine, { result: { ...e.result!, cuts: e.result!.cuts + extra, stars: extra === 1 ? 2 : 1, score: 800 } });

  it('is per engine and seeds a stable rng', () => {
    const a = new GameEngine(getLevel('first-cut')!);
    const b = new GameEngine(getLevel('first-cut')!);
    expect(attemptOf(a)).toBe(attemptOf(a));
    expect(attemptOf(a)).not.toBe(attemptOf(b));
    expect(attemptRng(attemptOf(a), CRATE_SALT)()).toBe(attemptRng(attemptOf(a), CRATE_SALT)());
  });

  it('remembers the Streak Keeper outcome, so a replay (sheet remount) never re-offers it', () => {
    const a = new GameEngine(getLevel('first-cut')!);
    expect(attemptOf(a).streak).toBeNull();
    attemptOf(a).streak = 'kept';
    expect(attemptOf(a).streak).toBe('kept');
    expect(attemptOf(new GameEngine(getLevel('first-cut')!)).streak).toBeNull();
  });

  it('shield saves exactly one cut over par', () => {
    expect(shieldSaves(4, 3)).toBe(true);
    expect(shieldSaves(3, 3)).toBe(false);
    expect(shieldSaves(5, 3)).toBe(false);
  });

  it('restores three stars and the at-par score for one cut over', () => {
    const base = solved('first-cut');
    const e = overPar(base, 1);
    attemptOf(e).shield = true;
    const { result, boost } = settle(e);
    expect(boost.shield).toBe('saved');
    expect(result.stars).toBe(3);
    expect(result.cuts).toBe(e.result!.cuts);
    expect(result.score).toBe(base.result!.score);
  });

  it('leaves two cuts over, par results and unshielded runs alone', () => {
    const base = solved('first-cut');
    const two = overPar(base, 2);
    attemptOf(two).shield = true;
    expect(settle(two).result.stars).toBe(1);
    expect(settle(two).boost.shield).toBe('idle');
    const none = overPar(base, 1);
    expect(settle(none).result.stars).toBe(2);
    expect(settle(none).boost.shield).toBeNull();
  });

  it('reports Golden Saw', () => {
    const e = solved('first-cut');
    attemptOf(e).golden = true;
    expect(settle(e).boost.golden).toBe(true);
  });
});
