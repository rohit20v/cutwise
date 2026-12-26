import { boardTheme } from '../../../game/themes/themes';

const hex = (n: number) => `#${n.toString(16).padStart(6, '0')}`;

/** Shop preview: the theme's own tokens (scoped via data-theme-swatch) plus its board colours. */
export function ThemeSwatch({ theme }: { theme: string }) {
  const b = boardTheme(theme);
  return (
    <svg className="ws-preview" viewBox="0 0 56 56" data-theme-swatch={theme} aria-hidden="true">
      <rect className="sw-bg" width="56" height="56" />
      <rect className="sw-text" x="6" y="7" width="22" height="3" rx="1.5" />
      <rect className="sw-text-2" x="6" y="13" width="14" height="2" rx="1" />
      <rect className="sw-accent" x="36" y="6" width="14" height="6" rx="3" />
      <rect className="sw-card" x="5.5" y="20.5" width="45" height="30" rx="4" />
      <rect x="9" y="24" width="38" height="23" rx="2.5" fill={hex(b.surface)} />
      <path d="M14 29h14l-4 12H14z" fill={hex(b.targetFill)} stroke={hex(b.targetLine)} strokeWidth="1" strokeDasharray="2 1.5" />
      <path d="M31 28h12l1 14H34z" fill="#c8a274" stroke="#1a110a" strokeOpacity=".7" strokeWidth=".8" />
      <circle cx="42" cy="30" r="2" fill={hex(b.accent)} />
    </svg>
  );
}
