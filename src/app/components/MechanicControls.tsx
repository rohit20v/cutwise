import { useEffect, useId, useState } from 'react';
import { audio } from '../../game/audio/AudioManager';
import type { GameEngine } from '../../game/engine/GameEngine';
import { BELT_STEP, latheAngle } from '../../game/engine/rules';
import { haptics } from '../../game/platform/haptics';
import { prefersReducedMotion } from '../../hooks/motion';
import { useEngineSummary } from '../../hooks/useStores';
import { Icon } from './Icon';
import { useAssistedCutting } from './LiveRegion';
import '../../styles/mechanics.css';

/** The belt runs at this fraction of its speed while a stroke is being aimed. */
const AIM_SLOW = 0.25;

interface Props {
  engine: GameEngine;
  /** A sheet or menu covers the game: the belt holds still. */
  paused: boolean;
  replaying: boolean;
  announce: (text: string, key?: string) => void;
}

/**
 * Lathe (Turn / Cut) and conveyor (Run / Stop / Step) controls, plus the host-side wiring those
 * mechanics need: the belt clock and the assisted-cutting flag the night board reads. Renders nothing
 * on levels without a lathe or a belt.
 */
export function MechanicControls({ engine, paused, replaying, announce }: Props) {
  const { lathe, conveyor } = engine.level;
  const s = useEngineSummary(engine);
  const assisted = useAssistedCutting();
  const helpId = useId();
  // Conveyor: free running, or heading for a stop point on the BELT_STEP grid (Stop, Step).
  const [running, setRunning] = useState(() => !assisted && !prefersReducedMotion());
  const [goal, setGoal] = useState<number | null>(null);
  const active = !s.solved && !replaying;

  useEffect(() => {
    engine.assisted = assisted;
    // Assisted cutting holds the belt still; Step still moves it on request.
    if (assisted) setRunning(false);
  }, [engine, assisted]);

  // Restart: the engine puts the belt back at 0, so the controls start over too.
  useEffect(
    () =>
      engine.onEvent((e) => {
        if (e.type !== 'reset') return;
        setGoal(null);
        setRunning(!engine.assisted && !prefersReducedMotion());
      }),
    [engine],
  );

  // Belt clock: only while the belt is moving and the game is in play.
  useEffect(() => {
    if (!conveyor || paused || !active || (!running && goal === null)) return;
    let raf = 0;
    let last = performance.now();
    const loop = (now: number) => {
      const dt = Math.min(0.05, (now - last) / 1000) * (engine.cutPreview ? AIM_SLOW : 1);
      last = now;
      if (goal !== null && engine.beltTime + dt >= goal) {
        engine.tick(goal - engine.beltTime);
        setGoal(null);
        return;
      }
      engine.tick(dt);
      raf = requestAnimationFrame(loop);
    };
    raf = requestAnimationFrame(loop);
    return () => cancelAnimationFrame(raf);
  }, [engine, conveyor, paused, active, running, goal]);

  const turn = () => {
    if (!engine.turnLathe()) return;
    audio.play('tick');
    haptics.impact('light');
    announce(`Turned to ${latheAngle(engine.pieces)}°`, 'turn');
  };
  const cut = () => {
    const res = engine.cutOnLathe();
    if (res.ok) {
      audio.play('cut');
      haptics.impact('medium');
    } else {
      audio.play('reject');
      haptics.notify('warning');
    }
  };
  const toggleBelt = () => {
    if (running) {
      setRunning(false);
      setGoal(Math.ceil(engine.beltTime / BELT_STEP - 1e-9) * BELT_STEP);
      announce('Belt stopping', 'belt');
    } else {
      setGoal(null);
      setRunning(true);
      announce('Belt running', 'belt');
    }
  };
  const step = () => {
    const to = Math.round((engine.beltTime + BELT_STEP) / BELT_STEP) * BELT_STEP;
    if (prefersReducedMotion()) engine.tick(to - engine.beltTime);
    else setGoal(to);
  };

  const mounted = !!lathe && engine.pieces.some((p) => p.mounted);
  const canRun = !assisted && active;
  const moving = running || goal !== null;

  // Keyboard: T turns the lathe, B runs or stops the belt (not while a sheet is open or a field has focus).
  useEffect(() => {
    if (!lathe && !conveyor) return;
    const onKey = (e: KeyboardEvent) => {
      const target = e.target as HTMLElement | null;
      if (paused || !active || e.altKey || e.metaKey || e.ctrlKey || target?.matches?.('input, select, textarea')) return;
      const k = e.key.toLowerCase();
      if (k === 't' && lathe) turn();
      else if (k === 'b' && conveyor && canRun) toggleBelt();
    };
    window.addEventListener('keydown', onKey);
    return () => window.removeEventListener('keydown', onKey);
  });

  if (lathe) {
    const angle = latheAngle(engine.pieces);
    return (
      <div className="mech" role="group" aria-label="Lathe" aria-describedby={helpId}>
        <span id={helpId} className="sr-only">
          Stock on the lathe can only be cut along the fixed saw line. Turn rotates it {lathe.step} degrees; press T to turn. Moving a piece takes it off the lathe.
        </span>
        <span className="mech__readout tabular">
          <span className="mech__dial" style={{ transform: `rotate(${angle}deg)` }} aria-hidden="true" />
          <span className="sr-only">Spindle at </span>
          {angle}°
        </span>
        <button type="button" className="mech__btn" onClick={turn} disabled={!active || !mounted} aria-keyshortcuts="T">
          <Icon name="rotate-r" size={18} /> Turn {lathe.step}°
        </button>
        <button type="button" className="mech__btn mech__btn--primary" onClick={cut} disabled={!active || !mounted}>
          <Icon name="saw" size={18} /> Cut
        </button>
      </div>
    );
  }
  if (conveyor) {
    return (
      <div className="mech" role="group" aria-label="Conveyor belt" aria-describedby={helpId}>
        <span id={helpId} className="sr-only">
          Boards on the belt move sideways and wrap around. Press B to run or stop it; Step moves it a little. One cut across the belt counts once, however many boards it splits.
          {assisted && ' Assisted cutting holds the belt still.'}
        </span>
        <span className="mech__readout">
          <span className={`mech__lamp ${moving ? 'mech__lamp--on' : ''}`} aria-hidden="true" />
          {moving ? 'Running' : 'Stopped'}
        </span>
        <button type="button" className="mech__btn" onClick={toggleBelt} disabled={!canRun} aria-keyshortcuts="B">
          <Icon name={running ? 'pause' : 'play'} size={18} /> {running ? 'Stop belt' : 'Run belt'}
        </button>
        <button type="button" className="mech__btn" onClick={step} disabled={!active || moving}>
          Step
        </button>
      </div>
    );
  }
  return null;
}
