import { useEffect, useRef, useState, type CSSProperties, type PointerEvent } from 'react';
import { audio } from '../../game/audio/AudioManager';
import { haptics } from '../../game/platform/haptics';
import { lowPower, subscribePower } from '../../game/platform/power';
import '../../styles/hero.css';

/**
 * The Home plank. Cheap by construction: the idle loop is one CSS animation per element (transform and
 * opacity only, no script while it runs); script wakes only on a pointer event or at the end of a cycle
 * (to pick the next cut). It pauses with the page and is off under reduced motion and battery saver.
 */

type Pt = { x: number; y: number };
interface Cut {
  pa: string;
  pb: string;
  vars: Record<string, string>;
}

/** Cut position (% of the plank width at the top and at the bottom edge); each cycle takes the next one. */
const SEEDS: ReadonlyArray<readonly [number, number]> = [
  [58, 44],
  [36, 50],
  [68, 60],
  [46, 30],
  [72, 54],
  [26, 40],
  [52, 62],
];
const MIN_DRAG = 26;
const MIN_CUT = 12;
const px = (n: number) => `${Math.round(n * 100) / 100}px`;

/** Split a w×h rectangle along the line through `p` with direction `d`; null when the line misses it or is too short. */
export function cutRect(p: Pt, d: Pt, w: number, h: number): Cut | null {
  const len = Math.hypot(d.x, d.y);
  if (len < 1e-6) return null;
  const corners: Pt[] = [
    { x: 0, y: 0 },
    { x: w, y: 0 },
    { x: w, y: h },
    { x: 0, y: h },
  ];
  const side = corners.map((c) => d.x * (c.y - p.y) - d.y * (c.x - p.x));
  const a: Pt[] = [];
  const b: Pt[] = [];
  const hits: Pt[] = [];
  for (let i = 0; i < 4; i++) {
    const c = corners[i];
    const n = corners[(i + 1) % 4];
    const s0 = side[i];
    const s1 = side[(i + 1) % 4];
    (s0 <= 0 ? a : b).push(c);
    if (s0 === 0) (s0 <= 0 ? b : a).push(c);
    if ((s0 < 0 && s1 > 0) || (s0 > 0 && s1 < 0)) {
      const t = s0 / (s0 - s1);
      const hit = { x: c.x + (n.x - c.x) * t, y: c.y + (n.y - c.y) * t };
      a.push(hit);
      b.push(hit);
      hits.push(hit);
    }
  }
  if (hits.length !== 2 || a.length < 3 || b.length < 3) return null;
  // Order the ends along the direction of travel: the saw enters at P and leaves at Q.
  let [P, Q] = hits;
  if ((Q.x - P.x) * d.x + (Q.y - P.y) * d.y < 0) [P, Q] = [Q, P];
  const kl = Math.hypot(Q.x - P.x, Q.y - P.y);
  if (kl < MIN_CUT) return null;
  const poly = (pts: Pt[]) => `polygon(${pts.map((q) => `${((q.x / w) * 100).toFixed(2)}% ${((q.y / h) * 100).toFixed(2)}%`).join(',')})`;
  return {
    pa: poly(a),
    pb: poly(b),
    vars: {
      '--kx': px(P.x),
      '--ky': px(P.y),
      '--kl': px(kl),
      '--ka': `${Math.atan2(Q.y - P.y, Q.x - P.x)}rad`,
      '--qx': px(Q.x),
      '--qy': px(Q.y),
      // Pieces drift along the line's normal; a slight twist, alternating direction.
      '--nx': px((-d.y / len) * 10),
      '--ny': px((d.x / len) * 10),
    },
  };
}

const DUST = [
  { '--dx': '-22px', '--dy': '16px' },
  { '--dx': '-10px', '--dy': '24px' },
  { '--dx': '4px', '--dy': '28px' },
  { '--dx': '16px', '--dy': '20px' },
  { '--dx': '26px', '--dy': '10px' },
  { '--dx': '-30px', '--dy': '6px' },
] as unknown as CSSProperties[];

function useReducedMotion() {
  const [rm, setRm] = useState(() => matchMedia('(prefers-reduced-motion: reduce)').matches);
  useEffect(() => {
    const mq = matchMedia('(prefers-reduced-motion: reduce)');
    const on = () => setRm(mq.matches);
    mq.addEventListener('change', on);
    return () => mq.removeEventListener('change', on);
  }, []);
  return rm;
}

export function HeroPlank() {
  const root = useRef<HTMLDivElement>(null);
  const live = useRef<HTMLDivElement>(null);
  const drag = useRef<{ id: number; p: Pt; far: boolean } | null>(null);
  const cycle = useRef(0);
  const timer = useRef(0);
  const reduced = useReducedMotion();
  const [low, setLow] = useState(lowPower);
  const [user, setUser] = useState(false);
  const [run, setRun] = useState(0);
  // The oak texture lives in a lazy chunk; the plain oak colour shows until it is ready.
  const [wood, setWood] = useState('');
  useEffect(() => {
    let alive = true;
    import('../../game/rendering/woodTextures')
      .then((m) => alive && setWood(m.generateWoodCanvas('oak', 512, 48).toDataURL('image/jpeg', 0.85)))
      .catch(() => {});
    return () => {
      alive = false;
    };
  }, []);
  useEffect(() => subscribePower(() => setLow(lowPower())), []);
  useEffect(() => () => clearTimeout(timer.current), []);

  const size = () => {
    const el = root.current!;
    return { w: el.offsetWidth, h: el.offsetHeight };
  };
  const apply = (cut: Cut) => {
    const el = root.current!;
    el.style.setProperty('--pa', cut.pa);
    el.style.setProperty('--pb', cut.pb);
    for (const k in cut.vars) el.style.setProperty(k, cut.vars[k]);
    el.style.setProperty('--rot', `${cycle.current % 2 ? -1.6 : 1.6}deg`);
  };
  /** Pick the next idle cut (called with the plank joined and at rest). */
  const next = () => {
    const { w, h } = size();
    const [t, b] = SEEDS[(cycle.current * 3 + 1) % SEEDS.length];
    cycle.current++;
    const cut = cutRect({ x: (t / 100) * w, y: 0 }, { x: ((b - t) / 100) * w, y: h }, w, h);
    if (cut) apply(cut);
  };
  useEffect(() => {
    next();
    const sync = () => root.current?.toggleAttribute('data-paused', document.hidden);
    sync();
    document.addEventListener('visibilitychange', sync);
    return () => document.removeEventListener('visibilitychange', sync);
  }, []);

  const mode = user ? 'user' : reduced || low ? 'off' : 'idle';

  const hideLive = () => {
    if (live.current) live.current.style.opacity = '0';
  };
  const local = (e: PointerEvent): Pt => {
    const r = root.current!.getBoundingClientRect();
    return { x: e.clientX - r.left, y: e.clientY - r.top };
  };
  const knock = () => {
    haptics.impact('light');
    if (reduced) return;
    root.current?.animate(
      [
        { transform: 'translateY(0) rotate(0)' },
        { transform: 'translateY(2px) rotate(-0.7deg)', offset: 0.25 },
        { transform: 'translateY(-1px) rotate(0.5deg)', offset: 0.55 },
        { transform: 'translateY(0) rotate(0)' },
      ],
      { duration: 320, easing: 'ease-out' },
    );
  };
  const saw = (to: Pt) => {
    const st = drag.current;
    if (!st) return;
    drag.current = null;
    hideLive();
    const { w, h } = size();
    const cut = cutRect(st.p, { x: to.x - st.p.x, y: to.y - st.p.y }, w, h);
    if (!cut) return knock();
    apply(cut);
    audio.play('cut'); // a no-op until the first tap anywhere has unlocked audio
    haptics.impact('light');
    if (reduced) {
      // No motion: the halves jump apart, then back.
      root.current!.dataset.rm = '1';
      clearTimeout(timer.current);
      timer.current = window.setTimeout(() => {
        delete root.current!.dataset.rm;
        next();
      }, 1100);
    } else {
      setUser(true);
      setRun((n) => n + 1);
    }
  };

  const down = (e: PointerEvent) => {
    if (e.button !== 0 || drag.current || (root.current && 'rm' in root.current.dataset)) return;
    drag.current = { id: e.pointerId, p: local(e), far: false };
    root.current!.setPointerCapture(e.pointerId);
  };
  const move = (e: PointerEvent) => {
    const st = drag.current;
    if (!st || st.id !== e.pointerId) return;
    const q = local(e);
    const dist = Math.hypot(q.x - st.p.x, q.y - st.p.y);
    if (dist < 6) return;
    st.far = dist >= MIN_DRAG;
    const l = live.current;
    if (l && !user) {
      l.style.opacity = '1';
      l.style.left = px(st.p.x);
      l.style.top = px(st.p.y);
      l.style.width = px(dist);
      l.style.transform = `rotate(${Math.atan2(q.y - st.p.y, q.x - st.p.x)}rad)`;
    }
    const { w, h } = size();
    if (st.far && (q.x < 0 || q.y < 0 || q.x > w || q.y > h)) saw(q);
  };
  const up = (e: PointerEvent) => {
    const st = drag.current;
    if (!st || st.id !== e.pointerId) return;
    if (st.far) return saw(local(e));
    drag.current = null;
    hideLive();
    if (e.type === 'pointerup') knock();
  };

  const style = { backgroundColor: 'var(--oak)', ...(wood && { backgroundImage: `url(${wood})` }) };
  return (
    <div
      ref={root}
      className="hp"
      aria-hidden="true"
      onPointerDown={down}
      onPointerMove={move}
      onPointerUp={up}
      onPointerCancel={up}
    >
      <div className="hp__base" />
      <div
        key={run}
        className="hp__stage"
        data-mode={mode}
        onAnimationIteration={(e) => {
          if (e.target === e.currentTarget.firstElementChild) next();
        }}
        onAnimationEnd={(e) => {
          if (mode === 'user' && e.target === e.currentTarget.firstElementChild) {
            next();
            setUser(false);
            setRun((n) => n + 1);
          }
        }}
      >
        <div className="hp__piece hp__a" style={style} />
        <div className="hp__piece hp__b" style={style} />
        <div className="hp__seam">
          <i className="hp__kerf" />
          <i className="hp__glint" />
        </div>
        {DUST.map((s, i) => (
          <i key={i} className="hp__dust" style={s} />
        ))}
      </div>
      <div ref={live} className="hp__live" />
    </div>
  );
}
