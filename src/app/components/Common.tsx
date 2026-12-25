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
    <span className="stars" aria-label={`${count} of ${max} stars`}>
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
