import { useId, useRef } from 'react';
import type { CustomLevel } from '../../../game/editor/model';
import { BOARD } from '../../../game/levels/levelTypes';
import { useDialog } from '../../../hooks/useDialog';
import { useExit } from '../../../hooks/useExit';
import { Icon } from '../Icon';

/** Sharing is not part of this release: present, announced, and inert (focusable, aria-disabled). */
export function ShareButton({ name }: { name: string }) {
  return (
    <button type="button" className="btn btn-ghost share-btn" aria-disabled="true" onClick={(e) => e.preventDefault()}>
      <Icon name="share" size={18} />
      <span>
        Share<span className="sr-only"> {name},</span>
      </span>
      <small>Coming soon</small>
    </button>
  );
}

const poly = (pts: readonly (readonly number[])[]) => pts.map((p) => p.join(',')).join(' ');

/** Plank and target as one small picture of the board. */
export function MiniPreview({ level }: { level: Pick<CustomLevel, 'plank' | 'target' | 'material'> }) {
  return (
    <svg className="mini" viewBox={`-0.4 -0.4 ${BOARD.width + 0.8} ${BOARD.height + 0.8}`} aria-hidden="true">
      <rect className="mini__board" x={0} y={0} width={BOARD.width} height={BOARD.height} rx={0.6} />
      <polygon className={`mini__target`} points={poly(level.target)} />
      <polygon className={`mini__plank shape--${level.material}`} points={poly(level.plank)} />
    </svg>
  );
}

/** Modal confirmation for destructive actions. */
export function Confirm({ title, body, action, onYes, onNo }: { title: string; body: string; action: string; onYes: () => void; onNo: () => void }) {
  const ref = useRef<HTMLDivElement>(null);
  const tid = useId();
  const bid = useId();
  const { ref: scrim, close: dismiss } = useExit(onNo);
  useDialog(ref, { onEscape: dismiss, initialFocus: '[data-autofocus]' });
  return (
    <div ref={scrim} className="scrim">
      <div ref={ref} className="sheet" role="alertdialog" aria-modal="true" aria-labelledby={tid} aria-describedby={bid} tabIndex={-1}>
        <h2 id={tid}>{title}</h2>
        <p id={bid}>{body}</p>
        <div className="sheet__actions">
          <button type="button" className="btn btn-secondary" data-autofocus onClick={dismiss}>
            Keep it
          </button>
          <button type="button" className="btn btn-danger" onClick={onYes}>
            {action}
          </button>
        </div>
      </div>
    </div>
  );
}
