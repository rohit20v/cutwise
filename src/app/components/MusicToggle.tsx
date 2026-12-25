import { audio } from '../../game/audio/AudioManager';
import { DEFAULT_SETTINGS, progress } from '../../game/progression/ProgressManager';
import { useProgress } from '../../hooks/useStores';
import { Icon } from './Icon';

/**
 * Always-visible music mute. Rendered once by App (fixed, above every page and sheet).
 * Mutes only the music; effects keep playing.
 */
export function MusicToggle() {
  const { settings } = useProgress();
  const on = settings.sound && !settings.musicMuted && settings.musicVolume > 0;
  return (
    <button
      className="music-toggle"
      aria-label={on ? 'Mute music' : 'Play music'}
      data-on={on}
      data-keep-active
      type="button"
      title={on ? 'Mute music' : 'Play music'}
      onClick={() => {
        audio.unlock();
        if (on) progress.updateSettings({ musicMuted: true });
        else
          progress.updateSettings({
            sound: true,
            musicMuted: false,
            musicVolume: settings.musicVolume > 0 ? settings.musicVolume : DEFAULT_SETTINGS.musicVolume,
          });
      }}
    >
      <Icon name={on ? 'music' : 'music-off'} size={20} />
    </button>
  );
}
