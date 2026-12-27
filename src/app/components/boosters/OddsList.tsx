import type { OddsRow } from '../../../game/boosters/loot';

/** Prize odds as a plain list (store requirement: shown before anything is spent). */
export function OddsList({ rows, title }: { rows: readonly OddsRow[]; title: string }) {
  return (
    <ul className="odds" aria-label={title}>
      {rows.map((r) => (
        <li key={r.cls} className="odds__row">
          <span className={`odds__swatch odds__swatch--${r.cls}`} aria-hidden="true" />
          <span className="odds__pct tabular">{r.pct}%</span>
          <span className="odds__label">{r.label}</span>
        </li>
      ))}
    </ul>
  );
}
