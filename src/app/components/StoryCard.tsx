import { useId, useRef } from 'react';
import type { LevelDef } from '../../game/levels/levelTypes';
import { prefersReducedMotion } from '../../hooks/motion';
import { useDialog } from '../../hooks/useDialog';
import { useExit } from '../../hooks/useExit';
import '../../styles/story.css';

type Story = NonNullable<LevelDef['story']>;

/**
 * A customer's work order from the Custom Orders chapter, drawn as a paper slip on the bench.
 * `request` shows before the level (who is asking and what for), `thanks` after it (the same slip,
 * stamped). With `onClose` it ends in a full-width button (48px touch target).
 */
export function StoryCard({ story, phase, onClose }: { story: Story; phase: 'request' | 'thanks'; onClose?: () => void }) {
  const titleId = useId();
  const thanks = phase === 'thanks';
  return (
    <section className="story-card" data-phase={phase} data-still={prefersReducedMotion() ? '' : undefined} aria-labelledby={titleId}>
      <p className="story-card__kind">{thanks ? 'Order complete' : 'New work order'}</p>
      <h2 id={titleId} className="story-card__client">
        {story.client}
      </h2>
      <p className="story-card__note">{thanks ? story.thanks : story.request}</p>
      {thanks && (
        <span className="story-card__stamp" aria-hidden="true">
          Delivered
        </span>
      )}
      {onClose && (
        <button type="button" className="btn btn-primary btn-block story-card__close" onClick={onClose}>
          {thanks ? 'Done' : 'Take the job'}
        </button>
      )}
    </section>
  );
}

/** The work order as a modal before a Custom Orders level starts. */
export function StoryIntro({ story, onClose }: { story: Story; onClose: () => void }) {
  const ref = useRef<HTMLDivElement>(null);
  const { ref: scrim, close } = useExit(onClose);
  useDialog(ref, { onEscape: close, initialFocus: '.story-card__close' });
  return (
    <div ref={scrim} className="scrim story-intro" onClick={close}>
      <div ref={ref} role="dialog" aria-modal="true" aria-label={`Work order from ${story.client}`} tabIndex={-1} onClick={(e) => e.stopPropagation()}>
        <StoryCard story={story} phase="request" onClose={close} />
      </div>
    </div>
  );
}
