import { useEffect, useRef } from 'react';
import '../../styles/backdrop.css';

/** Seeded PRNG so the mote field is identical every render (no layout/paint churn). */
function rng(seed: number) {
  let a = seed >>> 0;
  return () => {
    a = (a + 0x6d2b79f5) >>> 0;
    let t = a;
    t = Math.imul(t ^ (t >>> 15), t | 1);
    t ^= t + Math.imul(t ^ (t >>> 7), t | 61);
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
}

/** One tile of sawdust motes as stacked radial-gradients (pre-blurred, zero filters). */
function moteField(seed: number, count: number, minR: number, maxR: number, alpha: number): string {
  const r = rng(seed);
  const dots: string[] = [];
  for (let i = 0; i < count; i++) {
    const x = (r() * 100).toFixed(1);
    const y = (r() * 100).toFixed(1);
    const px = (minR + r() * (maxR - minR)).toFixed(1);
    const a = (alpha * (0.45 + r() * 0.55)).toFixed(2);
    const warm = r() < 0.3 ? '217,130,69' : '240,206,150';
    dots.push(`radial-gradient(circle ${px}px at ${x}% ${y}%, rgba(${warm},${a}), rgba(${warm},0) 100%)`);
  }
  return dots.join(',');
}

const MOTES = [
  { cls: 'bd-motes-a', bg: moteField(11, 16, 2, 4, 0.55) },
  { cls: 'bd-motes-b', bg: moteField(23, 12, 3, 6, 0.4) },
  { cls: 'bd-motes-c', bg: moteField(37, 9, 5, 9, 0.22) },
];

/**
 * Ambient workshop backdrop for wide screens. Pure CSS transform/opacity keyframes on a
 * handful of elements: no JS loop, no canvas, no layout. Hidden (display:none) below 720px.
 */
export function Backdrop() {
  const ref = useRef<HTMLDivElement>(null);

  useEffect(() => {
    const el = ref.current;
    if (!el) return;
    const sync = () => {
      el.dataset.paused = document.hidden ? 'true' : 'false';
    };
    sync();
    document.addEventListener('visibilitychange', sync);
    return () => document.removeEventListener('visibilitychange', sync);
  }, []);

  return (
    <div ref={ref} className="backdrop" aria-hidden="true" data-paused="false">
      <div className="bd-anim bd-plank bd-plank-l" />
      <div className="bd-anim bd-plank bd-plank-r" />
      <div className="bd-anim bd-plank bd-plank-l2" />
      <div className="bd-anim bd-light bd-light-a" />
      <div className="bd-anim bd-light bd-light-b" />
      {MOTES.map((m) => (
        <div key={m.cls} className={`bd-anim bd-motes ${m.cls}`} style={{ backgroundImage: m.bg }} />
      ))}
      <div className="bd-vignette" />
    </div>
  );
}
