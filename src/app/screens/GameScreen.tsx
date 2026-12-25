import { useEffect, useMemo, useState } from 'react';
import { audio } from '../../game/audio/AudioManager';
import { GameEngine } from '../../game/engine/GameEngine';
import { getLevel, levelIndex, nextLevel } from '../../game/levels/levelRegistry';
import { haptics } from '../../game/platform/haptics';
import { progress } from '../../game/progression/ProgressManager';
import { useEngineSummary } from '../../hooks/useStores';
import { DifficultyMeter, IconButton, TopBar } from '../components/Common';
import { CompletionSheet, type CompletionInfo } from '../components/CompletionSheet';
import { GameCanvas } from '../components/GameCanvas';
import { Icon, type IconName } from '../components/Icon';
import { SettingsSheet } from '../components/SettingsSheet';

const ROTATE_SNAP = 0.4;

export function GameScreen({ levelId, onExit, onPlay }: { levelId: string; onExit: () => void; onPlay: (id: string) => void }) {
  const level = getLevel(levelId)!;
  const [engine] = useState(() => new GameEngine(level));
  const s = useEngineSummary(engine);
  const [completion, setCompletion] = useState<CompletionInfo | null>(null);
  const [menuOpen, setMenuOpen] = useState(false);
  const [hintOpen, setHintOpen] = useState(false);
  const [objective, setObjective] = useState(true);
  const [toast, setToast] = useState<typeof s.message>(null);
  const [rotatedOnce, setRotatedOnce] = useState(false);
  const number = levelIndex(levelId) + 1;
  const next = nextLevel(levelId);

  // Engine events → sound, haptics, progress.
  useEffect(() => {
    let completeTimer = 0;
    const off = engine.onEvent((e) => {
      if (e.type === 'placed') {
        if (e.fitted) {
          audio.play('fit');
          haptics.impact('light');
        } else audio.play(e.snapped ? 'snap' : 'place');
      } else if (e.type === 'rotated') {
        setRotatedOnce(true);
      } else if (e.type === 'solved') {
        audio.play('solve');
        haptics.notify('success');
        const prev = progress.level(level.id).bestScore;
        const { newBest } = progress.recordResult(level.id, e.result);
        completeTimer = window.setTimeout(() => setCompletion({ result: e.result, newBest, previousBest: prev }), 1100);
      }
    });
    return () => {
      off();
      clearTimeout(completeTimer);
    };
  }, [engine, level.id]);

  // Toasts from engine messages.
  useEffect(() => {
    if (!s.message) return;
    setToast(s.message);
    const t = window.setTimeout(() => setToast(null), 2400);
    return () => clearTimeout(t);
  }, [s.message]);

  // Objective banner fades after the first action or a few seconds.
  useEffect(() => {
    const t = window.setTimeout(() => setObjective(false), 4500);
    return () => clearTimeout(t);
  }, []);
  useEffect(() => {
    if (s.cuts > 0 || s.hasMoved) setObjective(false);
  }, [s.cuts, s.hasMoved]);

  const rotate = (deg: number) => {
    if (!s.selectedId) return;
    audio.play('tick');
    haptics.impact('light');
    engine.rotatePiece(s.selectedId, deg, ROTATE_SNAP);
  };

  // Keyboard shortcuts (optional on desktop).
  useEffect(() => {
    const onKey = (e: KeyboardEvent) => {
      if (menuOpen || completion) return;
      const k = e.key.toLowerCase();
      const step = e.shiftKey ? 15 : 90;
      if ((e.metaKey || e.ctrlKey) && k === 'z') {
        e.preventDefault();
        if (e.shiftKey) engine.redo();
        else engine.undo();
      } else if (k === 'y' && (e.metaKey || e.ctrlKey)) engine.redo();
      else if (k === 's') engine.setTool('saw');
      else if (k === 'm' || k === 'v') engine.setTool('move');
      else if (k === 'q' && engine.selectedId) engine.rotatePiece(engine.selectedId, -step, ROTATE_SNAP);
      else if (k === 'e' && engine.selectedId) engine.rotatePiece(engine.selectedId, step, ROTATE_SNAP);
      else if (k === 'escape') engine.select(null);
    };
    window.addEventListener('keydown', onKey);
    return () => window.removeEventListener('keydown', onKey);
  }, [engine, menuOpen, completion]);

  const coach = useMemo((): { icon: IconName; text: string } | null => {
    if (s.solved || hintOpen || objective) return null;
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
      return { icon: 'rotate-r', text: s.selectedId ? 'Turn it with ⟳ or double-tap' : 'Select a piece to turn it' };
    }
    return null;
  }, [level.coach, s, hintOpen, objective, rotatedOnce]);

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

  return (
    <main className="screen game">
      <TopBar
        left={<IconButton icon="back" label="All levels" onClick={onExit} />}
        title={
          <>
            <div className="eyebrow tabular">Level {String(number).padStart(2, '0')}</div>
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
        {s.solved && <span className="chip chip--good">Solved</span>}
      </div>

      <div className="board">
        <GameCanvas engine={engine} />
        <div className={`board__objective ${objective && !hintOpen ? '' : 'board__objective--hidden'}`}>{level.objective}</div>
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
        {toast && (
          <div key={toast.id} className={`toast ${toast.kind === 'warn' ? 'toast--warn' : ''}`} role="status">
            {toast.text}
          </div>
        )}
        {coach && (
          <div className="coach">
            <Icon name={coach.icon} size={18} />
            {coach.text}
          </div>
        )}
        {s.tool === 'move' && s.selectedId && !s.solved && (
          <div className="rotate-dock">
            <IconButton icon="rotate-l" label="Rotate left 90°" onClick={() => rotate(-90)} />
            <IconButton icon="rotate-r" label="Rotate right 90°" onClick={() => rotate(90)} />
          </div>
        )}
      </div>

      <div className="tool-switch" data-tool={s.tool} role="group" aria-label="Tool">
        <span className="tool-switch__thumb" />
        <button aria-pressed={s.tool === 'saw'} onClick={tb(() => engine.setTool('saw'))} disabled={s.solved}>
          <Icon name="saw" size={19} /> Saw
        </button>
        <button aria-pressed={s.tool === 'move'} onClick={tb(() => engine.setTool('move'))} disabled={s.solved}>
          <Icon name="hand" size={19} /> Move
        </button>
      </div>

      <nav className="toolbar" aria-label="Actions">
        <button className="toolbar__btn" onClick={tb(() => engine.undo())} disabled={!s.canUndo}>
          <Icon name="undo" />
          UNDO
        </button>
        <button className="toolbar__btn" onClick={tb(() => engine.redo())} disabled={!s.canRedo}>
          <Icon name="redo" />
          REDO
        </button>
        <button className="toolbar__btn" onClick={tb(restart)} disabled={!s.canUndo && s.cuts === 0}>
          <Icon name="restart" />
          RESTART
        </button>
        <button
          className="toolbar__btn"
          onClick={tb(() => {
            if (!hintOpen) {
              setHintOpen(true);
              if (s.hintStep === 0) engine.nextHint();
            } else engine.nextHint();
          })}
          disabled={s.solved || (hintOpen && s.hintStep >= s.maxHintStep)}
        >
          <Icon name="hint" />
          {hintOpen && s.hintStep < s.maxHintStep ? 'SHOW CUT' : 'HINT'}
        </button>
        <button className="toolbar__btn toolbar__btn--primary" onClick={tb(() => engine.check())} disabled={s.solved}>
          <Icon name="check" />
          CHECK
        </button>
      </nav>

      {menuOpen && (
        <SettingsSheet
          onClose={() => setMenuOpen(false)}
          inGame={{
            onRestart: restart,
            onQuit: onExit,
          }}
        />
      )}
      {completion && (
        <CompletionSheet
          level={level}
          levelNumber={number}
          info={completion}
          hasNext={!!next}
          onNext={() => next && onPlay(next.id)}
          onReplay={() => onPlay(level.id)}
          onLevels={onExit}
        />
      )}
    </main>
  );
}
