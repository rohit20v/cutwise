import { useEffect, useMemo, useRef, useState, type CSSProperties } from 'react';
import { solutionCutChords } from '../../game/engine/solutionRunner';
import { bounds } from '../../game/geometry/polygon';
import type { Point, Polygon } from '../../game/geometry/types';
import type { LevelDef } from '../../game/levels/levelTypes';
import { useLevels } from '../../hooks/useLevels';
import '../../styles/backdrop.css';

/**
 * Desktop margins show the bench's cutting plans: a real level's target and plank,
 * with its actual solution cuts ruled in one at a time, then the next plan.
 *
 * Cost model: SVG + CSS keyframes only. The next plan is triggered by an
 * `animationend` event (no timers, no rAF). Not mounted at all below 1100px.
 */

interface Plan {
  n: number;
  name: string;
  cuts: number;
  viewBox: string;
  /** Board units per CSS pixel at the drawn size, so strokes stay ~1px without non-scaling-stroke. */
  unit: number;
  target: string[];
  plank: string;
  kerfs: string[][];
}

const REDUCED = '(prefers-reduced-motion: reduce)';

const path = (poly: readonly Point[]) => `M${poly.map(([x, y]) => `${+x.toFixed(3)} ${+y.toFixed(3)}`).join('L')}Z`;
const line = ([a, b]: [Point, Point]) => `M${+a[0].toFixed(3)} ${+a[1].toFixed(3)}L${+b[0].toFixed(3)} ${+b[1].toFixed(3)}`;

function buildPlans(levels: readonly LevelDef[]): Plan[] {
  return levels.map((level, i) => {
    const boards = [level.plank, ...(level.extraPlanks ?? [])].map((p) => p.shape);
    const all: Polygon = [...boards.flat(), ...level.target.flat()];
    const b = bounds(all);
    const pad = 0.6;
    return {
      n: i + 1,
      name: level.name,
      cuts: level.parCuts,
      viewBox: `${b.minX - pad} ${b.minY - pad} ${b.maxX - b.minX + pad * 2} ${b.maxY - b.minY + pad * 2}`,
      unit: Math.max(b.maxX - b.minX + pad * 2, (b.maxY - b.minY + pad * 2) * (280 / 420)) / 280,
      target: level.target.map(path),
      plank: boards.map(path).join(''),
      kerfs: solutionCutChords(level).map((g) => g.map(line)),
    };
  });
}

function useMedia(query: string): boolean {
  const [on, setOn] = useState(() => globalThis.matchMedia?.(query).matches ?? false);
  useEffect(() => {
    const m = globalThis.matchMedia?.(query);
    if (!m) return;
    const sync = () => setOn(m.matches);
    m.addEventListener('change', sync);
    return () => m.removeEventListener('change', sync);
  }, [query]);
  return on;
}

/** Timing (seconds). One plan ≈ 2.2 + 0.9·cuts + 3.2 hold + 0.9 fade. */
const T_PLANK = 0.5;
const T_CUTS = 2.1;
const T_STEP = 0.9;
const T_HOLD = 3.2;

function PlanDrawing({ plan, delay, onDone, still }: { plan: Plan; delay: number; onDone: () => void; still: boolean }) {
  const end = T_CUTS + plan.kerfs.length * T_STEP + T_HOLD;
  const style = { '--d0': `${delay}s`, '--end': `${end}s` } as CSSProperties;
  return (
    <figure
      className={`bd-plan ${still ? 'bd-plan--still' : ''}`}
      style={style}
      onAnimationEnd={(e) => {
        if (e.target === e.currentTarget && e.animationName === 'bd-out') onDone();
      }}
    >
      <svg viewBox={plan.viewBox} preserveAspectRatio="xMidYMid meet" style={{ '--u': plan.unit } as CSSProperties}>
        {plan.target.map((d, i) => (
          <path key={i} className="bd-target" d={d} />
        ))}
        <path className="bd-plank" d={plan.plank} pathLength={1} style={{ '--t': `${T_PLANK}s` } as CSSProperties} />
        {plan.kerfs.map((group, i) =>
          group.map((d, j) => (
            <path key={`${i}-${j}`} className="bd-kerf" d={d} pathLength={1} style={{ '--t': `${T_CUTS + i * T_STEP}s` } as CSSProperties} />
          )),
        )}
      </svg>
      <figcaption>
        <span>No. {plan.n}</span>
        <span>{plan.name}</span>
        <span>
          {plan.cuts} {plan.cuts === 1 ? 'cut' : 'cuts'}
        </span>
      </figcaption>
    </figure>
  );
}

function Side({ plans, start, delay, still }: { plans: Plan[]; start: number; delay: number; still: boolean }) {
  const [i, setI] = useState(start);
  const [first, setFirst] = useState(true);
  const plan = plans[i % plans.length];
  return (
    <PlanDrawing
      key={i}
      plan={plan}
      still={still}
      delay={first ? delay : 0}
      onDone={() => {
        setFirst(false);
        setI((v) => v + 2);
      }}
    />
  );
}

export default function Plans() {
  const data = useLevels();
  return data && <PlanBoard levels={data.LEVELS} />;
}

function PlanBoard({ levels }: { levels: readonly LevelDef[] }) {
  const plans = useMemo(() => buildPlans(levels), [levels]);
  const still = useMedia(REDUCED);
  const ref = useRef<HTMLDivElement>(null);

  useEffect(() => {
    const el = ref.current;
    if (!el) return;
    const sync = () => (el.dataset.paused = document.hidden ? 'true' : 'false');
    sync();
    document.addEventListener('visibilitychange', sync);
    return () => document.removeEventListener('visibilitychange', sync);
  }, []);

  // Start somewhere mid-campaign so the first plans have a few cuts to watch.
  return (
    <div ref={ref} className="backdrop" aria-hidden="true" data-paused="false">
      <div className="bd-side bd-side--l">
        <Side plans={plans} start={12} delay={0.8} still={still} />
      </div>
      <div className="bd-side bd-side--r">
        <Side plans={plans} start={13} delay={5.5} still={still} />
      </div>
    </div>
  );
}
