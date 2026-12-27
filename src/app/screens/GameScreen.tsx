import { useCallback, useEffect, useId, useMemo, useRef, useState, useSyncExternalStore, type CSSProperties } from 'react';
import { lowPower } from '../../game/platform/power';
import { RhythmStreak } from '../../game/rhythm';
import { audio } from '../../game/audio/AudioManager';
import { GameEngine } from '../../game/engine/GameEngine';
import { ReplayPlayer, stepsFromSolution } from '../../game/engine/ReplayPlayer';
import { haptics } from '../../game/platform/haptics';
import { availableTools, TOOL_INFO, type ToolId } from '../../game/engine/tools';
import { progress } from '../../game/progression/ProgressManager';
import { prefersReducedMotion } from '../../hooks/motion';
import { useEngineSummary } from '../../hooks/useStores';
import { DifficultyMeter, IconButton, TopBar } from '../components/Common';
import { CompletionSheet, type CompletionInfo } from '../components/CompletionSheet';
import { GameCanvas } from '../components/GameCanvas';
import { LiveRegion, useAnnouncer, useAssistedCutting } from '../components/LiveRegion';
import { Icon, type IconName } from '../components/Icon';
import { SettingsSheet } from '../components/SettingsSheet';
import { PERFECT_EVENT, SLOWMO_EVENT, type GameRenderer, type PerfectDetail } from '../../game/rendering/GameRenderer';
import '../../styles/juice.css';
import '../../styles/replay.css';
import { plural } from '../format';
import { preloadMeta, type GameStart } from '../session';
import { hintsRemaining, spendFreeHint } from '../../game/meta/meta';
import { AdBanner } from '../components/ads/AdBanner';
import { getProvider, subscribeAds } from '../../game/ads/ads';
import { toolCoach } from '../components/toolCoach';
import { ShareButton } from '../components/ShareButton';
import { StoryIntro } from '../components/StoryCard';
import { HintSheet } from '../components/ads/HintSheet';
import { undoAllowanceFor } from '../session';
// Static, not lazy: it is tiny, and a chunk that fails to load (offline, after a deploy) must not blank the game.
import { UndoSheet } from '../components/UndoSheet';
import { useSuppressAds } from '../components/ads/suppress';
import type { TrackId } from '../../game/meta/rank';
import { attemptOf } from '../../game/boosters/attempt';
import { BoostSheet } from '../components/boosters/BoostSheet';
import { useBoost } from '../components/boosters/useBoost';
import { useHappyUntil } from '../components/boosters/useHappy';
import { BoosterIcon } from '../components/boosters/BoosterIcon';
import '../../styles/boosters.css';
import { MechanicControls } from '../components/MechanicControls';
import { stampFor } from '../../game/meta/stamps';

const ROTATE_SNAP = 0.4;
/** Keyboard nudge distance (board units) and the snap radius used with it; Shift = fine. */
const NUDGE = 0.5;
const NUDGE_FINE = 0.1;
const NUDGE_SNAP = 0.25;
const NUDGE_SNAP_FINE = 0.05;

/** How long the "Perfect ×N" label stays up. */
const PERFECT_LABEL_MS = 900;

function rewardsAnnouncement(r: CompletionInfo['rewards']): string {
  if (!r) return '';
  const parts = [r.chips > 0 && `${plural(r.chips, 'chip')}`, r.xp > 0 && `${r.xp} XP`, r.streak >= 2 && `streak ${r.streak}`, r.rankUp && `workshop rank ${r.rankUp.to}`];
  const earned = parts.filter(Boolean).join(', ');
  return earned && `Earned ${earned}`;
}

export function GameScreen({ start, onTrack }: { start: GameStart; /** Open Level select on a track (rank-up "Try it"). */ onTrack: (track: TrackId) => void }) {
  const { level, label, session } = start;
  // Current streak of consecutive 3-star completions.
  const metaStreak = useSyncExternalStore(progress.subscribe, () => progress.meta.streak);
  const streak = session.mode === 'custom' ? 0 : metaStreak;
  const hintsAllowed = session.hints !== false;
  const tools = useMemo(() => availableTools(level), [level]);
  const usedTools = useSyncExternalStore(progress.subscribe, () => progress.meta.tools);
  const [engine] = useState(() => {
    const e = new GameEngine(level);
    e.setUndoAllowance(undoAllowanceFor(session, level));
    return e;
  });
  // Master Craftsman stamp: its goal stays hidden until the level has been cleared once.
  const stampOn = session.mode === 'campaign';
  const stamped = useSyncExternalStore(progress.subscribe, () => progress.meta.stamps).includes(level.id);
  const revealed = useSyncExternalStore(progress.subscribe, () => progress.meta.cleared).includes(level.id);
  const stampGoal = useMemo(() => (stampOn && revealed ? stampFor(level).goal : ''), [stampOn, revealed, level]);
  const s = useEngineSummary(engine);
  const [completion, setCompletion] = useState<CompletionInfo | null>(null);
  const [menuOpen, setMenuOpen] = useState(false);
  const [hintOpen, setHintOpen] = useState(false);
  /** Custom Orders: the customer's work order shows before play starts. */
  const [storyOpen, setStoryOpen] = useState(() => !!level.story);
  // One hint unlock covers every hint step of this attempt (also across Restart).
  const [hintUnlocked, setHintUnlocked] = useState(false);
  const [hintSheet, setHintSheet] = useState(false);
  /** Out-of-undos sheet: open, and for which attempt (an extra undo is only ever granted to that attempt). */
  const [undoSheet, setUndoSheet] = useState<number | null>(null);
  const attemptNo = useRef(0);
  const freeHints = useSyncExternalStore(progress.subscribe, hintsRemaining);
  const [objective, setObjective] = useState(true);
  const [toast, setToast] = useState<typeof s.message>(null);
  const [rotatedOnce, setRotatedOnce] = useState(false);
  const [replay, setReplay] = useState<ReplayPlayer | null>(null);
  const [perfect, setPerfect] = useState<{ id: number; x: number; y: number; combo: number } | null>(null);
  /** Rhythm bonus: cuts on the music's beat. `n` = consecutive on-beat cuts. */
  const [beat, setBeat] = useState<{ id: number; n: number } | null>(null);
  const boardRef = useRef<HTMLDivElement>(null);
  const rendererRef = useRef<GameRenderer | null>(null);
  // Memory modes: the target shows in full for a moment once it can actually be seen, then fades. The
  // clock starts when the board's first frame is on screen and the entry wipe (`delayMs` after mount) is over.
  const [mountedAt] = useState(() => performance.now());
  const revealUntil = useRef(0);
  const revealTimer = useRef(0);
  useEffect(() => () => window.clearTimeout(revealTimer.current), []);
  const applyReveal = (r: GameRenderer) => {
    const rv = session.targetReveal;
    if (!rv) return;
    const now = performance.now();
    revealUntil.current ||= Math.max(now, mountedAt + (rv.delayMs ?? 0)) + rv.ms;
    const left = revealUntil.current - now;
    window.clearTimeout(revealTimer.current);
    if (left <= 0) return r.setTargetAlpha(rv.alpha);
    r.setTargetAlpha(1);
    revealTimer.current = window.setTimeout(() => rendererRef.current?.setTargetAlpha(rv.alpha), left);
  };
  const { message: liveMessage, announce } = useAnnouncer();
  const assisted = useAssistedCutting();
  // Boosters: one per attempt (Boost button), plus the Happy Hour badge while it runs.
  const boostersOn = session.boosters !== false && session.mode !== 'custom';
  const boost = useBoost({ engine, level, mode: session.mode, summary: s, paused: !!replay, announce });
  const stash = useSyncExternalStore(progress.subscribe, () => progress.meta.boosters);
  const stashCount = stash.laser + stash.xray + stash.shield + stash.golden;
  const adsOn = useSyncExternalStore(subscribeAds, () => getProvider().name !== 'none');
  const happyUntil = useHappyUntil();
  const helpId = useId();

  // Reward code is a separate chunk: start loading it now so completion can stay synchronous.
  useEffect(() => {
    preloadMeta();
  }, []);

  // Tell the session when the player leaves it. Deferred so StrictMode's simulated unmount/remount
  // (which re-runs the effect body) cancels it.
  const endTimer = useRef(0);
  useEffect(() => {
    window.clearTimeout(endTimer.current);
    return () => {
      endTimer.current = window.setTimeout(() => session.onEnd?.(), 0);
    };
  }, [session]);

  // Engine events → sound, haptics, progress.
  useEffect(() => {
    let completeTimer = 0;
    let beatTimer = 0;
    let cancelled = false;
    const rhythm = new RhythmStreak();
    const off = engine.onEvent((e) => {
      if (e.type === 'reset') {
        rhythm.reset();
        attemptNo.current++;
      }
      if (e.type === 'cut') {
        const hit = audio.onBeat();
        if (hit !== null) {
          const n = rhythm.record(hit);
          if (hit) {
            engine.stats.onBeat++;
            // The label shows every hit; speech only at streak milestones (3, 6, ...), so it never talks over the cuts.
            if (n % 3 === 0) announce(`On beat, ${n} in a row`, 'beat');
            setBeat((b) => ({ id: (b?.id ?? 0) + 1, n }));
            window.clearTimeout(beatTimer);
            beatTimer = window.setTimeout(() => setBeat(null), PERFECT_LABEL_MS);
          }
        }
        if (e.perfect) {
          announce(e.combo > 1 ? `Perfect cut, combo ${e.combo}` : 'Perfect cut', 'perfect');
          audio.play('perfect', { step: e.combo });
          haptics.pattern(e.combo > 1 ? 'combo' : 'perfect', e.combo);
        }
        if (engine.tool !== 'saw') progress.markToolUsed(engine.tool);
        announce(`Cut ${engine.cuts} of par ${level.parCuts}, ${plural(engine.pieces.length, 'piece')}`, 'cut');
      } else if (e.type === 'placed') {
        announce(
          e.fitted
            ? `Piece fitted on the outline, ${engine.fitted.size} of ${engine.pieces.length} fitted`
            : e.snapped
              ? 'Piece snapped into place'
              : 'Piece placed',
          'placed',
        );
        if (e.fitted) audio.play('fit');
        else audio.play(e.snapped ? 'snap' : 'place');
        haptics.wood('place', level.plank.material);
      } else if (e.type === 'glued') {
        progress.markToolUsed('glue');
        announce('Pieces glued', 'placed');
      } else if (e.type === 'rotated') {
        setRotatedOnce(true);
        announce('Piece rotated', 'rotated');
      } else if (e.type === 'solved') {
        // Sessions that announce their own solves (Speed Cut's running score) keep this one quiet: one message per solve.
        if (session.announceSolve !== false) announce(`Level solved. Score ${e.result.score}, ${plural(e.result.stars, 'star')}${e.result.underPar ? ', under par' : ''}`, 'solved');
        audio.play('solve');
        haptics.pattern('solve');
        if (e.result.stars === 3 && engine.cuts > 0 && engine.stats.perfectCuts === engine.cuts && !prefersReducedMotion() && !lowPower()) rendererRef.current?.flourish();
        const showSheet = (info: CompletionInfo) => {
          if (cancelled) return;
          const earned = rewardsAnnouncement(info.rewards);
          if (earned) announce(earned, 'rewards');
          completeTimer = window.setTimeout(() => setCompletion(info), 1100);
        };
        const info = session.complete(engine);
        if (info instanceof Promise) void info.then(showSheet);
        else showSheet(info);
      }
    });
    return () => {
      off();
      cancelled = true;
      clearTimeout(completeTimer);
      clearTimeout(beatTimer);
    };
  }, [engine, level.parCuts, session, announce]);

  // Perfect-cut label: the renderer reports where the kerf is; combos of 2+ get a short "Perfect ×N".
  useEffect(() => {
    const board = boardRef.current;
    if (!board) return;
    let hide = 0;
    let id = 0;
    const onPerfect = (ev: Event) => {
      const { x, y, combo } = (ev as CustomEvent<PerfectDetail>).detail;
      if (combo < 2) return;
      const r = board.getBoundingClientRect();
      setPerfect({ id: ++id, x: Math.min(Math.max(x - r.left, 56), r.width - 56), y: Math.max(y - r.top, 28), combo });
      window.clearTimeout(hide);
      hide = window.setTimeout(() => setPerfect(null), PERFECT_LABEL_MS);
    };
    const onSlowmo = () => audio.play('slowmo');
    board.addEventListener(PERFECT_EVENT, onPerfect);
    board.addEventListener(SLOWMO_EVENT, onSlowmo);
    return () => {
      board.removeEventListener(PERFECT_EVENT, onPerfect);
      board.removeEventListener(SLOWMO_EVENT, onSlowmo);
      window.clearTimeout(hide);
    };
  }, []);

  // Music builds as the outline fills up.
  useEffect(() => audio.setMusicIntensity(s.fitProgress), [s.fitProgress]);
  useEffect(() => () => audio.setMusicIntensity(0), []);

  // Announce the level once on entry.
  useEffect(() => {
    announce(`${label}, ${level.name}. ${level.objective}`, 'intro');
  }, [announce, label, level]);

  // Ghost replay: a fresh engine is driven from rAF; the player's own engine is never touched.
  const startReplay = (kind: 'mine' | 'solution') => {
    const steps = kind === 'mine' ? [...engine.actionLog] : stepsFromSolution(level);
    const reducedMotion = prefersReducedMotion();
    setHintOpen(false);
    setReplay(new ReplayPlayer(level, steps, { reducedMotion }));
    announce(kind === 'mine' ? 'Replaying your cuts. Press Escape to skip.' : 'Replaying the solution. Press Escape to skip.', 'replay');
  };
  const wasReplaying = useRef(false);
  useEffect(() => {
    if (replay) wasReplaying.current = true;
    else if (wasReplaying.current) {
      wasReplaying.current = false;
      announce('Replay finished', 'replay');
    }
  }, [replay, announce]);
  useEffect(() => {
    if (!replay) return;
    let raf = 0;
    let last = performance.now();
    let startup = 0.6; // let the canvas swap engines before the first step
    const loop = (now: number) => {
      const dt = Math.min(0.05, (now - last) / 1000);
      last = now;
      if (startup > 0) startup -= dt;
      else replay.update(dt);
      if (replay.done) setReplay(null);
      else raf = requestAnimationFrame(loop);
    };
    raf = requestAnimationFrame(loop);
    return () => cancelAnimationFrame(raf);
  }, [replay]);

  // Toasts from engine messages.
  useEffect(() => {
    if (!s.message) return;
    setToast(s.message);
    announce(s.message.text, 'message');
    const t = window.setTimeout(() => setToast(null), 2400);
    return () => clearTimeout(t);
  }, [s.message, announce]);

  // Objective banner fades after the first action or a few seconds.
  useEffect(() => {
    const t = window.setTimeout(() => setObjective(false), 4500);
    return () => clearTimeout(t);
  }, []);
  useEffect(() => {
    if (s.cuts > 0 || s.hasMoved) setObjective(false);
  }, [s.cuts, s.hasMoved]);

  const flip = () => {
    if (!s.selectedId) return;
    audio.play('tick');
    haptics.impact('light');
    engine.flipPiece(s.selectedId, ROTATE_SNAP);
    announce('Piece flipped', 'rotated');
  };

  const rotate = (deg: number) => {
    if (!s.selectedId) return;
    audio.play('tick');
    haptics.impact('light');
    engine.rotatePiece(s.selectedId, deg, ROTATE_SNAP);
  };

  // Undo from any control: the engine enforces the per-attempt allowance, the UI explains a refusal.
  const doUndo = useCallback(() => {
    const r = engine.undo();
    // The sheet announces itself (dialog name and description on focus): no separate message.
    if (r === 'limit') setUndoSheet(attemptNo.current);
    else if (r === 'undone' && engine.undosLeft !== null) announce(`Undone. ${engine.undosLeft} ${engine.undosLeft === 1 ? 'undo' : 'undos'} left.`, 'undo');
  }, [engine, announce]);

  // Keyboard play. Shortcuts are global to the game screen but never fire while a dialog is open
  // or while focus is in a form field; Enter only counts as "Check" when no button has focus.
  useEffect(() => {
    const onKey = (e: KeyboardEvent) => {
      const target = e.target as HTMLElement | null;
      if (target?.matches?.('input, select, textarea') || e.altKey) return;
      if (menuOpen || completion || boost.open || storyOpen || hintSheet || undoSheet !== null) return;
      const k = e.key.toLowerCase();
      if (replay) {
        if (k === 'escape') {
          replay.skip();
          setReplay(null);
        }
        return;
      }
      const step = e.shiftKey ? 15 : 90;
      const sel = engine.selectedId;
      const arrow = { arrowleft: [-1, 0], arrowright: [1, 0], arrowup: [0, -1], arrowdown: [0, 1] }[k];
      if ((e.metaKey || e.ctrlKey) && k === 'z') {
        e.preventDefault();
        if (e.shiftKey) engine.redo();
        else doUndo();
      } else if (k === 'y' && (e.metaKey || e.ctrlKey)) engine.redo();
      else if (e.metaKey || e.ctrlKey) return;
      else if (k === 's') engine.setTool('saw');
      else if (k === 'm' || k === 'v') engine.setTool('move');
      else if (k >= '1' && k <= '9' && tools[Number(k) - 1]) engine.setTool(tools[Number(k) - 1]);
      else if (k === 'f' && sel && level.flippable) {
        engine.flipPiece(sel, ROTATE_SNAP);
        announce('Piece flipped', 'rotated');
      }
      else if (k === 'q' && sel) engine.rotatePiece(sel, -step, ROTATE_SNAP);
      else if (k === 'e' && sel) engine.rotatePiece(sel, step, ROTATE_SNAP);
      else if (k === '[' || k === ']') {
        const id = engine.cycleSelection(k === ']' ? 1 : -1);
        if (id) announce(`${engine.describePiece(id)}. Arrow keys move, Q and E rotate.`, 'select');
      } else if (arrow && sel && engine.tool === 'move' && !engine.solved) {
        e.preventDefault();
        const d = e.shiftKey ? NUDGE_FINE : NUDGE;
        engine.nudgePiece(sel, arrow[0] * d, arrow[1] * d, e.shiftKey ? NUDGE_SNAP_FINE : NUDGE_SNAP);
      } else if (k === 'enter' && (target === document.body || target?.classList.contains('board'))) {
        e.preventDefault();
        engine.check();
      } else if (k === 'escape' && sel) {
        engine.select(null);
        announce('Selection cleared', 'select');
      }
    };
    window.addEventListener('keydown', onKey);
    return () => window.removeEventListener('keydown', onKey);
  }, [engine, menuOpen, completion, boost.open, storyOpen, hintSheet, undoSheet, replay, announce, tools, doUndo]);

  // Assisted cutting: saw along the most recently revealed hint line (no pointer needed).
  const sawAlongHint = () => engine.sawAlongHint();

  const coach = useMemo((): { icon: IconName; text: string; pointAt?: ToolId } | null => {
    if (s.solved || hintOpen || objective) return null;
    if (level.coach === 'jigsaw' || level.coach === 'chisel' || level.coach === 'glue') {
      return toolCoach(level.coach, s.tool, usedTools.includes(level.coach), !!s.selectedId);
    }
    if (level.coach === 'cut') {
      if (s.cuts === 0) return { icon: 'swipe', text: 'Swipe across the plank to saw it' };
      if (s.tool === 'saw' && !s.hasMoved) return { icon: 'hand', text: 'Tap Move to pick up a piece' };
      if (s.tool === 'move' && !s.hasMoved) return { icon: 'hand', text: 'Drag a piece onto the outline' };
    }
    if (level.coach === 'move') {
      if (s.cuts > 0 && s.tool === 'saw' && !s.hasMoved) return { icon: 'hand', text: 'Switch to Move to arrange pieces' };
      if (s.tool === 'move' && s.fittedCount < 2 && s.pieceCount > 1) return { icon: 'hand', text: 'Fill the whole outline' };
    }
    if (level.coach === 'rotate' && s.tool === 'move' && s.pieceCount > 1 && !rotatedOnce) {
      return { icon: 'rotate-r', text: s.selectedId ? 'Turn it with the rotate buttons or double-tap' : 'Select a piece to turn it' };
    }
    return null;
  }, [level.coach, s, hintOpen, objective, rotatedOnce, usedTools]);
  const coachText = coach?.text;
  useEffect(() => {
    if (coachText) announce(coachText, 'coach');
  }, [coachText, announce]);

  const restart = () => {
    engine.restart();
    setHintOpen(false);
    setMenuOpen(false);
    setCompletion(null);
  };

  const tb = (fn: () => void) => () => {
    audio.unlock();
    audio.play('button');
    fn();
  };
  const overPar = s.cuts > s.parCuts;
  useSuppressAds(menuOpen || !!completion || !!replay);

  const runHint = () => {
    if (hintOpen && s.hintStep >= s.maxHintStep) startReplay('solution');
    else if (!hintOpen) {
      setHintOpen(true);
      if (s.hintStep === 0) engine.nextHint();
    } else engine.nextHint();
  };
  const onHint = () => {
    if (!hintUnlocked) {
      if (!spendFreeHint()) return setHintSheet(true);
      setHintUnlocked(true);
      announce(`Hint unlocked. ${plural(hintsRemaining(), 'free hint')} left today.`, 'hint');
    }
    runHint();
  };

  return (
    <main className="screen game">
      <TopBar
        left={<IconButton icon="back" label={session.exit.label} onClick={session.exit.run} />}
        title={
          <>
            <div className="eyebrow tabular">{label}</div>
            <h1>{level.name}</h1>
            <div className="game__difficulty">
              <DifficultyMeter value={level.difficulty} />
            </div>
          </>
        }
        right={<IconButton icon="pause" label="Pause" onClick={() => setMenuOpen(true)} />}
      />

      <div className="game__status tabular">
        <span className={`chip ${overPar ? 'chip--over' : ''}`} data-testid="cuts">
          Cuts <strong>{s.cuts}</strong> / par {s.parCuts}
        </span>
        <span className="chip">
          Pieces <strong>{s.pieceCount}</strong>
        </span>
        {stampOn && (
          <span className="chip stamp-chip" data-testid="stamp-chip">
            <Icon name="stamp" size={14} />
            {stampGoal ? (
              <>
                <span className="sr-only">Master Craftsman stamp goal{stamped ? ', earned' : ''}: </span>
                {stamped && 'Stamped · '}
                <strong>{stampGoal}</strong>
              </>
            ) : (
              <>
                <span className="sr-only">Master Craftsman stamp goal, hidden until you finish this level</span>
                <strong aria-hidden="true">Stamp ?</strong>
              </>
            )}
          </span>
        )}
        {streak >= 2 && (
          <span className="chip chip--streak">
            <Icon name="flame" size={14} />
            <span className="sr-only">Streak </span>
            <strong>{streak}</strong>
          </span>
        )}
        {session.Hud && <session.Hud engine={engine} />}
        {boost.golden && (
          <span className="chip chip--gold" data-testid="golden-chip">
            <BoosterIcon id="golden" size={14} />
            <strong>Golden Saw ×2</strong>
          </span>
        )}
        {happyUntil > 0 && (
          <span className="chip chip--gold" data-testid="happy-chip">
            <Icon name="chips" size={14} />
            <strong>Happy Hour ×2</strong>
          </span>
        )}
        {s.solved && <span className="chip chip--good">Solved</span>}
      </div>

      <div id={helpId} className="sr-only">
        Cutting board. Sawing is done by dragging across the plank; moving is done by dragging a piece. Keyboard: press S for the saw and M for move.
        In move mode, press right or left square bracket to select the next or previous piece, arrow keys to move it by half a unit, Shift plus arrow
        keys for a tenth of a unit, Q and E to turn it, F to flip it over on two-sided levels, Escape to deselect and Enter to check the result. Control or Command Z undoes. {tools.length > 2 && 'Number keys pick a tool; Jigsaw, Chisel and Glue need a pointer or touch. '}To cut without
        dragging, turn on Assisted cutting in Settings, open Hint until pencil lines show, then use Saw along hint line.
      </div>
      <div ref={boardRef} className="board" role="group" aria-label="Cutting board" aria-describedby={helpId} tabIndex={0}>
        <GameCanvas
          engine={replay ? replay.engine : engine}
          onRenderer={(r) => {
            rendererRef.current = r;
            boost.onRenderer(r);
            // After the first frame has actually been painted (its first render can block for a while on
            // shader setup), so the memory beat is never spent on a blank board.
            if (r && session.targetReveal) requestAnimationFrame(() => requestAnimationFrame(() => rendererRef.current === r && applyReveal(r)));
          }}
        />
        {session.Overlay && !replay && <session.Overlay engine={engine} />}
        {replay && (
          <button className="replay-overlay" autoFocus onClick={() => { replay.skip(); setReplay(null); }}>
            <span className="replay-overlay__banner">
              <span className="replay-overlay__dot" aria-hidden="true" /> Replay · tap to skip
            </span>
          </button>
        )}
        <div className={`board__objective ${objective && !hintOpen ? '' : 'board__objective--hidden'}`}>{level.objective.replace(/\.$/, '')}</div>
        {hintOpen && (
          <div className="hint-card" role="status">
            <Icon name="hint" />
            <p>
              {level.hint}
              {s.hintStep >= 2 && <span style={{ color: 'var(--text-2)' }}> Pencil lines show where to cut.</span>}
            </p>
            <IconButton icon="close" label="Close hint" onClick={() => setHintOpen(false)} />
          </div>
        )}
        {perfect && (
          <div key={`p${perfect.id}`} className="perfect-label" style={{ left: perfect.x, top: perfect.y }} aria-hidden="true">
            Perfect ×{perfect.combo}
          </div>
        )}
        {storyOpen && level.story && <StoryIntro story={level.story} onClose={() => {
          setStoryOpen(false);
          // The "Under N seconds" stamp clock starts when the work order is closed, not when it opened.
          engine.stats.startedAt = Date.now();
        }} />}
        {beat && (
          <div key={`b${beat.id}`} className="perfect-label beat-label" aria-hidden="true">
            On beat{beat.n > 1 ? ` ×${beat.n}` : ''}
          </div>
        )}
        {toast && (
          <div key={`t${toast.id}`} className={`toast ${toast.kind === 'warn' ? 'toast--warn' : ''}`} aria-hidden="true">
            {toast.text}
          </div>
        )}
        {coach && (
          <div className="coach">
            <Icon name={coach.icon} size={18} />
            {coach.text}
          </div>
        )}
        {assisted && s.tool === 'saw' && s.hintStep >= 2 && !s.solved && !replay && (
          <div className="rotate-dock">
            <button className="btn btn-secondary assist-btn" onClick={tb(sawAlongHint)}>
              <Icon name="saw" size={18} /> Saw along hint line
            </button>
          </div>
        )}
        {s.tool === 'move' && s.selectedId && !s.solved && (
          <div className="rotate-dock">
            <IconButton icon="rotate-l" label="Rotate left 90°" onClick={() => rotate(-90)} />
            <IconButton icon="rotate-r" label="Rotate right 90°" onClick={() => rotate(90)} />
            {level.flippable && <IconButton icon="flip" label="Flip over" onClick={flip} />}
          </div>
        )}
      </div>

      <MechanicControls engine={engine} paused={menuOpen || !!completion || boost.open || hintSheet || undoSheet !== null || hintOpen || storyOpen} replaying={!!replay} announce={announce} />
      <div
        className={`tool-switch ${tools.length >= 4 ? 'tool-switch--many' : ''}`}
        role="group"
        aria-label="Tool"
        style={{ '--tools': tools.length, '--tool-index': Math.max(0, tools.indexOf(s.tool)) } as CSSProperties}
      >
        <span className="tool-switch__thumb" />
        {tools.map((t) => (
          <button key={t} aria-pressed={s.tool === t} data-coach={coach?.pointAt === t || undefined} onClick={tb(() => engine.setTool(t))} disabled={s.solved || !!replay}>
            <Icon name={TOOL_INFO[t].icon} size={19} /> <span className="tool-switch__label">{TOOL_INFO[t].label}</span>
            {TOOL_INFO[t].rank > 1 && !usedTools.includes(t) && <span className="badge-new tool-switch__new">New</span>}
          </button>
        ))}
      </div>

      <nav className={`toolbar ${boostersOn ? 'toolbar--boost' : ''}`} aria-label="Actions">
        {/* The accessible name starts with the visible text ("Undo · 2"), WCAG 2.5.3. */}
        <button className={`toolbar__btn ${s.undosLeft === null ? '' : 'toolbar__btn--count'}`} onClick={tb(doUndo)} disabled={!s.canUndo || !!replay}>
          <Icon name="undo" />
          {s.undosLeft === null ? 'Undo' : `Undo · ${s.undosLeft}`}
          {s.undosLeft !== null && <span className="sr-only">{s.undosLeft === 0 ? ' left, opens options' : ' left'}</span>}
        </button>
        <button className="toolbar__btn" onClick={tb(() => engine.redo())} disabled={!s.canRedo || !!replay}>
          <Icon name="redo" />
          Redo
        </button>
        <button className="toolbar__btn" onClick={tb(restart)} disabled={(!s.canUndo && s.cuts === 0) || !!replay}>
          <Icon name="restart" />
          Restart
        </button>
        <button
          className="toolbar__btn toolbar__btn--hint"
          hidden={!hintsAllowed}
          onClick={tb(onHint)}
          disabled={s.solved || !!replay}
        >
          <Icon name="hint" />
          {hintOpen ? (s.hintStep < s.maxHintStep ? 'Show cut' : 'Watch') : 'Hint'}
          {!hintUnlocked && (
            <>
              <span className="hint-badge" aria-hidden="true">
                {freeHints > 0 ? freeHints : 'Ad'}
              </span>
              <span className="sr-only"> · {freeHints > 0 ? `${freeHints} left today` : 'none left today'}</span>
            </>
          )}
        </button>
        {boostersOn && (
          <button className="toolbar__btn toolbar__btn--boost" onClick={tb(boost.openSheet)} disabled={s.solved || !!replay || !!boost.used}>
            <Icon name="bolt" />
            {boost.used ? 'Boosted' : 'Boost'}
            {!boost.used && (stashCount > 0 || adsOn) && (
              <>
                <span className="hint-badge" aria-hidden="true">
                  {stashCount > 0 ? stashCount : 'Ad'}
                </span>
                <span className="sr-only"> · {stashCount > 0 ? `${stashCount} in your stash` : 'watch an ad'}</span>
              </>
            )}
          </button>
        )}
        <button className="toolbar__btn toolbar__btn--primary" onClick={tb(() => engine.check())} disabled={s.solved || !!replay}>
          <Icon name="check" />
          Check
        </button>
      </nav>
      <AdBanner slot="bottom" />

      <LiveRegion message={liveMessage} />

      {hintSheet && (
        <HintSheet
          onClose={() => setHintSheet(false)}
          onUnlocked={() => {
            setHintSheet(false);
            setHintUnlocked(true);
            announce('Hint unlocked.', 'hint');
            runHint();
          }}
        />
      )}
      {undoSheet !== null && (
        <UndoSheet
          onClose={() => setUndoSheet(null)}
          onGranted={() => {
            setUndoSheet(null);
            // A late grant (the attempt was restarted or solved meanwhile) adds nothing.
            if (undoSheet !== attemptNo.current || engine.solved) return;
            engine.grantUndo();
            announce('Extra undo added.', 'undo');
          }}
          onRestart={() => {
            setUndoSheet(null);
            restart();
            announce(`Restarted. ${engine.undosLeft ?? 'Unlimited'} undos available.`, 'undo');
          }}
        />
      )}
      {boost.open && boost.context && <BoostSheet context={boost.context} draw={boost.draw} onApply={boost.apply} onClose={boost.closeSheet} />}
      {menuOpen && (
        <SettingsSheet
          onClose={() => setMenuOpen(false)}
          inGame={{
            onRestart: restart,
            onQuit: session.exit.run,
          }}
        />
      )}
      {completion && !replay && (
        <CompletionSheet
          level={level}
          levelLabel={label}
          info={completion}
          next={session.next}
          onReplay={session.replay}
          exit={session.exit}
          onWatchReplay={() => startReplay('mine')}
          onWatchSolution={hintsAllowed ? () => startReplay('solution') : undefined}
          onTrack={onTrack}
          boosters={boostersOn ? { attempt: attemptOf(engine), crate: session.mode === 'campaign' } : undefined}
          share={<ShareButton engine={engine} level={level} label={label} announce={(t) => announce(t, 'share')} />}
        />
      )}
    </main>
  );
}
