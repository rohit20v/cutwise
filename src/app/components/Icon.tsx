import type { ReactElement } from 'react';

export type IconName =
  | 'back'
  | 'settings'
  | 'undo'
  | 'redo'
  | 'restart'
  | 'hint'
  | 'check'
  | 'saw'
  | 'hand'
  | 'rotate-l'
  | 'rotate-r'
  | 'lock'
  | 'star'
  | 'close'
  | 'swipe'
  | 'pause'
  | 'play'
  | 'music'
  | 'music-off'
  | 'jigsaw'
  | 'chisel'
  | 'glue'
  | 'chips'
  | 'trophy'
  | 'book'
  | 'bag'
  | 'flame'
  | 'timer'
  | 'bolt'
  | 'clipboard'
  | 'pencil'
  | 'flip'
  | 'plus'
  | 'trash'
  | 'share'
  | 'rank'
  | 'stamp';

const paths: Record<IconName, ReactElement> = {
  back: <path d="M15 5l-7 7 7 7" />,
  close: <path d="M6 6l12 12M18 6L6 18" />,
  // Toothed gear, adapted from Lucide's "settings" icon (ISC licence, lucide.dev).
  settings: (
    <>
      <path d="M12.22 2h-.44a2 2 0 0 0-2 2v.18a2 2 0 0 1-1 1.73l-.43.25a2 2 0 0 1-2 0l-.15-.08a2 2 0 0 0-2.73.73l-.22.38a2 2 0 0 0 .73 2.73l.15.1a2 2 0 0 1 1 1.72v.51a2 2 0 0 1-1 1.74l-.15.09a2 2 0 0 0-.73 2.73l.22.38a2 2 0 0 0 2.73.73l.15-.08a2 2 0 0 1 2 0l.43.25a2 2 0 0 1 1 1.73V20a2 2 0 0 0 2 2h.44a2 2 0 0 0 2-2v-.18a2 2 0 0 1 1-1.73l.43-.25a2 2 0 0 1 2 0l.15.08a2 2 0 0 0 2.73-.73l.22-.39a2 2 0 0 0-.73-2.73l-.15-.08a2 2 0 0 1-1-1.74v-.5a2 2 0 0 1 1-1.74l.15-.09a2 2 0 0 0 .73-2.73l-.22-.38a2 2 0 0 0-2.73-.73l-.15.08a2 2 0 0 1-2 0l-.43-.25a2 2 0 0 1-1-1.73V4a2 2 0 0 0-2-2z" />
      <circle cx="12" cy="12" r="3" />
    </>
  ),
  pause: <path d="M9 5v14M15 5v14" />,
  play: <path d="M8 5.5v13l10.5-6.5z" />,
  jigsaw: (
    <>
      <path d="M4 15h9l3-3-3-3H4z" />
      <path d="M7 15v4M10 15v4M16 12h4" />
      <path d="M18 9.5c-1 .8-1 1.7 0 2.5s1 1.7 0 2.5" />
    </>
  ),
  chisel: (
    <>
      <path d="M14.5 3.5l6 6-3 3-6-6z" />
      <path d="M11.5 6.5L4 14l-1 7 7-1 7.5-7.5" />
    </>
  ),
  glue: (
    <>
      <path d="M9 3h6v3H9z" />
      <path d="M7 6h10l-1 14a1 1 0 0 1-1 1H9a1 1 0 0 1-1-1z" />
      <path d="M12 10c-1.2 1.6-1.8 2.8-1.8 3.8a1.8 1.8 0 0 0 3.6 0c0-1-.6-2.2-1.8-3.8z" />
    </>
  ),
  chips: (
    <>
      <ellipse cx="12" cy="7" rx="8" ry="3.5" />
      <path d="M4 7v5c0 1.9 3.6 3.5 8 3.5s8-1.6 8-3.5V7" />
      <path d="M4 12v5c0 1.9 3.6 3.5 8 3.5s8-1.6 8-3.5v-5" />
    </>
  ),
  stamp: (
    <>
      <circle cx="12" cy="12" r="9" />
      <path d="M8 12.5l3 3 5-6" />
    </>
  ),
  trophy: (
    <>
      <path d="M8 4h8v5a4 4 0 0 1-8 0z" />
      <path d="M8 6H5a3 3 0 0 0 3 4M16 6h3a3 3 0 0 1-3 4M12 13v4M8 21h8M9 17h6" />
    </>
  ),
  book: (
    <>
      <path d="M4 5a2 2 0 0 1 2-2h13v16H6a2 2 0 0 0-2 2z" />
      <path d="M4 19V5M19 19v2H6" />
    </>
  ),
  bag: (
    <>
      <path d="M5 8h14l-1 12H6z" />
      <path d="M9 8V6a3 3 0 0 1 6 0v2" />
    </>
  ),
  flame: <path d="M12 3c1 3 4 4.5 4 9a4 4 0 0 1-8 0c0-2 1-3.5 2-4.5 0 2 1 3 2 3 0-2.5-1-4.5 0-7.5z" />,
  timer: (
    <>
      <circle cx="12" cy="13" r="8" />
      <path d="M12 9v4l2.5 2.5M9.5 2h5" />
    </>
  ),
  bolt: <path d="M13 2L4 14h7l-1 8 9-12h-7z" />,
  clipboard: (
    <>
      <path d="M9 4h6v3H9z" />
      <path d="M9 5H6v16h12V5h-3M9 12h6M9 16h4" />
    </>
  ),
  pencil: (
    <>
      <path d="M15 4l5 5L9 20H4v-5z" />
      <path d="M13 6l5 5" />
    </>
  ),
  flip: (
    <>
      <path d="M12 3v18" strokeDasharray="2 2.5" />
      <path d="M9 7L3 17h6zM15 7l6 10h-6z" />
    </>
  ),
  plus: <path d="M12 5v14M5 12h14" />,
  trash: (
    <>
      <path d="M4 7h16M10 11v6M14 11v6" />
      <path d="M6 7l1 13h10l1-13M9 7V4h6v3" />
    </>
  ),
  share: (
    <>
      <circle cx="6" cy="12" r="2.5" />
      <circle cx="18" cy="6" r="2.5" />
      <circle cx="18" cy="18" r="2.5" />
      <path d="M8.2 10.8l7.6-3.6M8.2 13.2l7.6 3.6" />
    </>
  ),
  rank: (
    <>
      <path d="M12 3l2.6 5.3 5.9.9-4.3 4.1 1 5.8L12 16.3 6.8 19.1l1-5.8L3.5 9.2l5.9-.9z" />
      <path d="M12 8v5" />
    </>
  ),

  music: (
    <>
      <path d="M9 18V5.5l11-2V16" />
      <circle cx="6.5" cy="18" r="2.5" />
      <circle cx="17.5" cy="16" r="2.5" />
    </>
  ),
  'music-off': (
    <>
      <path d="M9 18V9.5M9 5.5l11-2V13" />
      <circle cx="6.5" cy="18" r="2.5" />
      <path d="M3 3l18 18" />
    </>
  ),
  undo: <path d="M9 14L4 9l5-5M4 9h10.5a5.5 5.5 0 010 11H11" />,
  redo: <path d="M15 14l5-5-5-5M20 9H9.5a5.5 5.5 0 000 11H13" />,
  restart: (
    <>
      <path d="M3.5 12a8.5 8.5 0 1 0 2.6-6.1" />
      <path d="M3 4v5h5" />
    </>
  ),
  hint: (
    <>
      <path d="M9 18h6M10 21h4" />
      <path d="M12 3a6 6 0 00-3.6 10.8c.7.6 1.1 1.4 1.1 2.2h5c0-.8.4-1.6 1.1-2.2A6 6 0 0012 3z" />
    </>
  ),
  check: <path d="M4.5 12.5l5 5 10-11" />,
  saw: (
    <>
      <circle cx="12" cy="12" r="7.5" />
      <circle cx="12" cy="12" r="2" />
      <path d="M12 2.5v2M12 19.5v2M2.5 12h2M19.5 12h2M5.3 5.3l1.4 1.4M17.3 17.3l1.4 1.4M5.3 18.7l1.4-1.4M17.3 6.7l1.4-1.4" />
    </>
  ),
  hand: (
    <path d="M8 13V5.5a1.5 1.5 0 013 0V11m0-1.5V4a1.5 1.5 0 013 0v7m0-5.5a1.5 1.5 0 013 0V13m0-4.5a1.5 1.5 0 013 0V15a7 7 0 01-7 7h-1.2a6 6 0 01-4.6-2.2L3.6 15.6a1.6 1.6 0 012.4-2.1L8 15" />
  ),
  'rotate-l': (
    <>
      <path d="M4.5 9.5A8 8 0 1 1 4 14" />
      <path d="M4 4v5.5h5.5" />
    </>
  ),
  'rotate-r': (
    <>
      <path d="M19.5 9.5A8 8 0 1 0 20 14" />
      <path d="M20 4v5.5h-5.5" />
    </>
  ),
  lock: (
    <>
      <rect x="5" y="11" width="14" height="10" rx="2" />
      <path d="M8 11V8a4 4 0 018 0v3" />
    </>
  ),
  star: <path d="M12 3l2.7 5.6 6.1.9-4.4 4.3 1 6.1L12 17l-5.4 2.9 1-6.1-4.4-4.3 6.1-.9z" />,
  swipe: (
    <>
      <path d="M3 17L21 7" strokeDasharray="2 3" />
      <circle cx="19" cy="8" r="2.5" />
    </>
  ),
};

export function Icon({ name, size = 22, filled = false, className }: { name: IconName; size?: number; filled?: boolean; className?: string }) {
  return (
    <svg
      className={className}
      width={size}
      height={size}
      viewBox="0 0 24 24"
      fill={filled ? 'currentColor' : 'none'}
      stroke="currentColor"
      strokeWidth={1.9}
      strokeLinecap="round"
      strokeLinejoin="round"
      aria-hidden="true"
    >
      {paths[name]}
    </svg>
  );
}
