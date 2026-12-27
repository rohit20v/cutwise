import type { BoosterId } from '../../../game/boosters/ids';

const paths: Record<BoosterId, React.ReactElement> = {
  laser: <path d="M4 20L20 4M4 14.5V20h5.5M14.5 4H20v5.5" />,
  xray: (
    <>
      <path d="M2 12s4-7 10-7 10 7 10 7-4 7-10 7S2 12 2 12z" />
      <circle cx="12" cy="12" r="3" />
    </>
  ),
  shield: (
    <>
      <path d="M12 3l8 3v6c0 5-3.5 8-8 9-4.5-1-8-4-8-9V6z" />
      <path d="M8.5 12l2.5 2.5 4.5-5" />
    </>
  ),
  golden: (
    <>
      <circle cx="12" cy="12" r="9" />
      <path d="M12 7l1.5 3.2 3.5.4-2.6 2.4.7 3.5L12 14.7 8.9 16.5l.7-3.5L7 10.6l3.5-.4z" />
    </>
  ),
};

/** Stroke icons for the four boosters (same style as the app's Icon set). */
export function BoosterIcon({ id, size = 22 }: { id: BoosterId; size?: number }) {
  return (
    <svg width={size} height={size} viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth={1.9} strokeLinecap="round" strokeLinejoin="round" aria-hidden="true">
      {paths[id]}
    </svg>
  );
}
