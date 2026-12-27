import { useRef } from 'react';

export interface RadioOption<T extends string> {
  id: T;
  name: string;
  desc: string;
}

interface Props<T extends string> {
  options: readonly RadioOption<T>[];
  value: T;
  onChange: (id: T) => void;
  /** Accessible name when there is no visible label. */
  label?: string;
  labelledBy?: string;
  describedBy?: string;
  /** Three cards in a row (single column on very narrow screens). */
  three?: boolean;
}

/** A radiogroup of cards with roving focus: arrows move and select, Home/End jump to the ends. */
export function RadioCards<T extends string>({ options, value, onChange, label, labelledBy, describedBy, three }: Props<T>) {
  const refs = useRef<(HTMLButtonElement | null)[]>([]);
  const choose = (i: number) => {
    const k = (i + options.length) % options.length;
    onChange(options[k].id);
    refs.current[k]?.focus();
  };
  const key = (e: React.KeyboardEvent, i: number) => {
    const to =
      e.key === 'ArrowRight' || e.key === 'ArrowDown' ? i + 1 : e.key === 'ArrowLeft' || e.key === 'ArrowUp' ? i - 1 : e.key === 'Home' ? 0 : e.key === 'End' ? options.length - 1 : null;
    if (to === null) return;
    e.preventDefault();
    choose(to);
  };
  return (
    <div className={`tracks${three ? ' tracks--3' : ''}`} role="radiogroup" aria-label={label} aria-labelledby={labelledBy} aria-describedby={describedBy}>
      {options.map((o, i) => (
        <button
          key={o.id}
          ref={(el) => {
            refs.current[i] = el;
          }}
          type="button"
          role="radio"
          aria-checked={value === o.id}
          tabIndex={value === o.id ? 0 : -1}
          className="track"
          onClick={() => onChange(o.id)}
          onKeyDown={(e) => key(e, i)}
        >
          <span className="track__name">{o.name}</span>
          <span className="track__desc">{o.desc}</span>
        </button>
      ))}
    </div>
  );
}
