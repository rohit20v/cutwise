import { useSyncExternalStore } from 'react';
import { audio } from '../../game/audio/AudioManager';
import { lowPower, subscribePower } from '../../game/platform/power';
import { DEFAULT_SETTINGS, progress } from '../../game/progression/ProgressManager';
import { useProgress } from '../../hooks/useStores';
import { Icon } from './Icon';

/**
 * Always-visible music mute. Rendered once by App (fixed, above every page and sheet).
 * Mutes only the music; effects keep playing. While battery saver pauses the music it shows as off,
 * and asking for music turns battery saver off (an explicit choice beats the automatic one).
 */
export function MusicToggle() {
  const { settings } = useProgress();
  const saving = useSyncExternalStore(subscribePower, lowPower);
  const on = settings.sound && !settings.musicMuted && settings.musicVolume > 0 && !saving;
  const label = on ? 'Mute music' : saving ? 'Play music (turns battery saver off)' : 'Play music';
  return (
    <button
      className="music-toggle"
      aria-label={label}
      data-on={on}
      data-keep-active
      type="button"
      title={label}
      onClick={() => {
        audio.unlock();
        if (on) progress.updateSettings({ musicMuted: true });
        else
          progress.updateSettings({
            sound: true,
            musicMuted: false,
            musicVolume: settings.musicVolume > 0 ? settings.musicVolume : DEFAULT_SETTINGS.musicVolume,
            ...(saving && { batterySaver: 'off' as const }),
          });
      }}
    >
      <Icon name={on ? 'music' : 'music-off'} size={20} />
    </button>
  );
}
