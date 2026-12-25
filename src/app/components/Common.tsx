import type { ReactNode } from 'react';
import { bounds } from '../../game/geometry/polygon';
import type { Polygon } from '../../game/geometry/types';
import { audio } from '../../game/audio/AudioManager';
import { Icon } from './Icon';

/** The CUTWISE wordmark, sawn through on a slight diagonal. */
export function Wordmark({ small = false }: { small?: boolean }) {
  return (
    <span className={`wordmark ${small ? 'wordmark--small' : ''}`} aria-label="CUTWISE" role="img">
      <span className="wordmark__half wordmark__half--top" aria-hidden="true">
        CUTWISE
      </span>
      <span className="wordmark__half wordmark__half--bottom" aria-hidden="true">
        CUTWISE
      </span>
      <span className="wordmark__kerf" aria-hidden="true" />
    </span>
  );
}

export function Stars({ count, max = 3 }: { count: number; max?: number }) {
  return (
    <span className="stars" role="img" aria-label={`${count} of ${max} stars`}>
      {Array.from({ length: max }, (_, i) => (
        <Icon key={i} name="star" filled className={i < count ? 'on' : ''} size={12} />
      ))}
    </span>
  );
}

/** Mini silhouette of a target shape. */
export function Silhouette({ polys, color = 'currentColor' }: { polys: Polygon[]; color?: string }) {
  const all = polys.flat();
  const b = bounds(all);
  const w = b.maxX - b.minX;
  const h = b.maxY - b.minY;
  const pad = Math.max(w, h) * 0.06;
  const d = polys.map((p) => `M${p.map(([x, y]) => `${x},${y}`).join('L')}Z`).join('');
  return (
    <svg viewBox={`${b.minX - pad} ${b.minY - pad} ${w + pad * 2} ${h + pad * 2}`} aria-hidden="true">
      <path d={d} fill={color} />
    </svg>
  );
}

export function TopBar({ left, title, right }: { left?: ReactNode; title?: ReactNode; right?: ReactNode }) {
  return (
    <header className="topbar">
      <div>{left}</div>
      <div className="topbar__title">{title}</div>
      <div>{right}</div>
    </header>
  );
}

export function IconButton({
  icon,
  label,
  onClick,
  disabled,
}: {
  icon: Parameters<typeof Icon>[0]['name'];
  label: string;
  onClick: () => void;
  disabled?: boolean;
}) {
  return (
    <button
      className="icon-btn"
      aria-label={label}
      title={label}
      type="button"
      disabled={disabled}
      onClick={() => {
        audio.unlock();
        audio.play('button');
        onClick();
      }}
    >
      <Icon name={icon} />
    </button>
  );
}

export function Switch({ checked, onChange, label }: { checked: boolean; onChange: (v: boolean) => void; label: string }) {
  return (
    <button
      type="button"
      role="switch"
      aria-checked={checked}
      aria-label={label}
      className="switch"
      onClick={() => {
        audio.unlock();
        audio.play('button');
        onChange(!checked);
      }}
    />
  );
}

/** Five-segment difficulty meter for a 1–10 rating. */
export function DifficultyMeter({ value, label = true }: { value: number; label?: boolean }) {
  const filled = Math.max(1, Math.round(value / 2));
  const tone = value >= 8 ? 'hard' : value >= 5 ? 'mid' : 'easy';
  return (
    <span className={`difficulty difficulty--${tone}`} role="img" aria-label={`Difficulty ${value} of 10, ${value >= 8 ? 'hard' : value >= 5 ? 'medium' : 'easy'}`} title={`Difficulty ${value}/10`}>
      {Array.from({ length: 5 }, (_, i) => (
        <i key={i} className={i < filled ? 'on' : ''} aria-hidden="true" />
      ))}
      {label && <span className="difficulty__text" aria-hidden="true">{value >= 8 ? 'Hard' : value >= 5 ? 'Medium' : 'Easy'}</span>}
    </span>
  );
}

/** Sparkline of the whole campaign's difficulty, highlighting the current level. */
export function DifficultyCurve({ values, current, done }: { values: number[]; current: number; done: number }) {
  const w = 300;
  const h = 44;
  const n = values.length;
  const x = (i: number) => (n <= 1 ? w / 2 : (i / (n - 1)) * (w - 8) + 4);
  const y = (v: number) => h - 4 - ((v - 1) / 9) * (h - 8);
  const pts = values.map((v, i) => `${x(i).toFixed(1)},${y(v).toFixed(1)}`).join(' ');
  const donePts = values.slice(0, Math.max(1, done)).map((v, i) => `${x(i).toFixed(1)},${y(v).toFixed(1)}`).join(' ');
  return (
    <svg className="curve" viewBox={`0 0 ${w} ${h}`} preserveAspectRatio="none" aria-label={`Campaign difficulty curve, rising from easy to hard. You are at level ${current + 1} of ${n}.`} role="img">
      <polyline points={pts} fill="none" stroke="var(--line-strong)" strokeWidth="2" strokeLinejoin="round" vectorEffect="non-scaling-stroke" />
      {done > 0 && (
        <polyline points={donePts} fill="none" stroke="var(--oak)" strokeWidth="2" strokeLinejoin="round" vectorEffect="non-scaling-stroke" />
      )}
      {current >= 0 && current < n && <circle cx={x(current)} cy={y(values[current])} r="4" fill="var(--accent)" />}
    </svg>
  );
}
