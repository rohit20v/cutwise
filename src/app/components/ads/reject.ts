import { audio } from '../../../game/audio/AudioManager';
import { haptics } from '../../../game/platform/haptics';

export const reducedMotion = (): boolean => window.matchMedia('(prefers-reduced-motion: reduce)').matches;

/** "No" feedback for a button: sound, haptic and (unless motion is reduced) a short horizontal shake. */
export function rejectFeedback(el: HTMLElement | null) {
  audio.play('reject');
  haptics.notify('warning');
  if (el && !reducedMotion()) {
    el.animate({ transform: ['translateX(0)', 'translateX(-6px)', 'translateX(5px)', 'translateX(-3px)', 'translateX(0)'] }, { duration: 320, easing: 'ease-out' });
  }
}
