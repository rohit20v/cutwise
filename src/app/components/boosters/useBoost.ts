import { useEffect, useMemo, useRef, useState } from 'react';
import { attemptOf, attemptRng, BOOST_SALT } from '../../../game/boosters/attempt';
import { BOOSTER_INFO, nextLaserCut, XRAY_MS, xrayPolygons, type BoostContext, type LaserCut } from '../../../game/boosters/boosters';
import type { BoosterId } from '../../../game/boosters/ids';
import type { GameEngine } from '../../../game/engine/GameEngine';
import type { EngineSummary } from '../../../game/engine/GameState';
import { solutionCutChords } from '../../../game/engine/solutionRunner';
import type { Point, Polygon } from '../../../game/geometry/types';
import type { LevelDef } from '../../../game/levels/levelTypes';
import type { PlayMode } from '../../../game/meta/meta';
import { progress } from '../../../game/progression/ProgressManager';
import type { GameRenderer } from '../../../game/rendering/GameRenderer';

const same = (a: readonly Point[], b: readonly Point[]) => a.every((p, i) => Math.abs(p[0] - b[i][0]) < 1e-6 && Math.abs(p[1] - b[i][1]) < 1e-6);

/**
 * In-level boost state for GameScreen: one booster per attempt, its effect on the board (through the
 * renderer's `showLaser` / `showXray`) and on the payout (Par Shield, Golden Saw: see session.ts).
 */
export function useBoost({
  engine,
  level,
  mode,
  summary: s,
  paused,
  announce,
}: {
  engine: GameEngine;
  level: LevelDef;
  mode: PlayMode;
  summary: EngineSummary;
  /** A replay is showing: keep overlays off it. */
  paused: boolean;
  announce: (text: string, key?: string) => void;
}) {
  const attempt = attemptOf(engine);
  const [renderer, onRenderer] = useState<GameRenderer | null>(null);
  const [used, setUsed] = useState<BoosterId | null>(attempt.used);
  const [open, setOpen] = useState(false);
  const [laser, setLaser] = useState<LaserCut | null>(null);
  const [xray, setXray] = useState<Polygon[] | null>(null);
  // The authored chords are only needed once a booster is in play.
  const chordCache = useRef<ReturnType<typeof solutionCutChords> | null>(null);
  const chords = () => (chordCache.current ??= solutionCutChords(level));

  const context = useMemo((): BoostContext | null => {
    if (!open) return null;
    return {
      cuts: engine.cuts,
      parCuts: level.parCuts,
      laser: nextLaserCut(level, engine.pieces, chords()) !== null,
      xray: xrayPolygons(level).length > 0,
      campaign: mode === 'campaign',
      conveyor: !!level.conveyor,
      paysFull: mode === 'campaign' ? !progress.meta.cleared.includes(level.id) : mode !== 'custom',
    };
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [open]);

  // Laser Guide stays until that cut is made (or the level ends); it follows the piece if it was moved meanwhile.
  useEffect(() => {
    if (!laser) return;
    const next = s.solved ? null : nextLaserCut(level, engine.pieces, chords());
    if (!next || !same(next.chord, laser.chord)) setLaser(null);
    else if (!same(next.seg, laser.seg)) setLaser(next);
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [s, laser, level, engine]);

  useEffect(() => {
    if (!xray) return;
    const t = window.setTimeout(() => setXray(null), XRAY_MS);
    return () => clearTimeout(t);
  }, [xray]);

  // The renderer is rebuilt when a replay swaps engines; re-send the overlays to whichever one is live.
  useEffect(() => {
    renderer?.showLaser(!paused && laser ? laser.seg : null);
  }, [renderer, laser, paused]);
  useEffect(() => {
    renderer?.showXray(!paused ? xray : null);
  }, [renderer, xray, paused]);

  const apply = (id: BoosterId) => {
    attempt.used = id;
    setUsed(id);
    if (id === 'laser') setLaser(nextLaserCut(level, engine.pieces, chords()));
    else if (id === 'xray') setXray(xrayPolygons(level));
    else if (id === 'shield') attempt.shield = true;
    else attempt.golden = true;
    announce(`${BOOSTER_INFO[id].name}. ${BOOSTER_INFO[id].text}`, 'boost');
  };

  return {
    onRenderer,
    used,
    open,
    openSheet: () => setOpen(true),
    closeSheet: () => setOpen(false),
    context,
    draw: attemptRng(attempt, BOOST_SALT),
    apply,
    golden: used === 'golden',
  };
}
