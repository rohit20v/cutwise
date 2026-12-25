import { useId } from 'react';
import '../../styles/medal.css';

const TEETH = 16;

/** "Under Par" medal: brass token with a saw-tooth rim and a "−1" mark. */
export function Medal({ size = 'sm', animate = false, title = 'Under par medal', decorative = false }: { size?: 'sm' | 'lg'; animate?: boolean; title?: string; decorative?: boolean }) {
  const id = useId().replace(/:/g, '');
  const rim = Array.from({ length: TEETH }, (_, i) => {
    const a = (i / TEETH) * Math.PI * 2;
    const b = ((i + 0.5) / TEETH) * Math.PI * 2;
    const c = ((i + 1) / TEETH) * Math.PI * 2;
    const p = (r: number, t: number) => `${(32 + r * Math.cos(t)).toFixed(2)},${(32 + r * Math.sin(t)).toFixed(2)}`;
    return `${i === 0 ? 'M' : 'L'}${p(27, a)} L${p(31, b)} L${p(27, c)}`;
  }).join(' ') + ' Z';
  return (
    <svg className={`medal medal--${size}${animate ? ' medal--animate' : ''}`} viewBox="0 0 64 64" {...(decorative ? { 'aria-hidden': true } : { role: 'img', 'aria-label': title })}>
      <defs>
        <linearGradient id={`g${id}`} x1="0" y1="0" x2="1" y2="1">
          <stop offset="0" stopColor="#E8B27A" />
          <stop offset="0.55" stopColor="#D98245" />
          <stop offset="1" stopColor="#9A5426" />
        </linearGradient>
      </defs>
      <path d={rim} fill={`url(#g${id})`} stroke="#6E4A31" strokeWidth="1" strokeLinejoin="round" />
      <circle cx="32" cy="32" r="22" fill="#2C2D29" stroke="#C8A274" strokeWidth="2" />
      <circle cx="32" cy="32" r="18.5" fill="none" stroke="#C8A274" strokeOpacity="0.4" strokeWidth="1" />
      <text x="32" y={size === 'sm' ? 38 : 36} textAnchor="middle" fontSize="20" fontWeight="800" fill="#E8B27A" fontFamily="Archivo Variable, Archivo, system-ui, sans-serif">
        −1
      </text>
      {size === 'lg' && (
        <text x="32" y="46" textAnchor="middle" fontSize="7" fontWeight="700" letterSpacing="1.5" fill="#C8A274" fontFamily="Archivo Variable, Archivo, system-ui, sans-serif">
          PAR
        </text>
      )}
    </svg>
  );
}
