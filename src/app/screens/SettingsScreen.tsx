import { useState } from 'react';
import { audio } from '../../game/audio/AudioManager';
import { progress } from '../../game/progression/ProgressManager';
import { useProgress } from '../../hooks/useStores';
import '../../styles/settings.css';
import { IconButton, Switch, TopBar } from '../components/Common';
import { VolumeSlider } from '../components/SettingsSheet';

/** Labels only — the music code itself is loaded lazily by the audio engine. */
const TRACK_OPTIONS = [
  { id: 'sawdust', name: 'Sawdust', desc: 'Lo-fi electric piano' },
  { id: 'dusk', name: 'Dusk', desc: 'Ambient kalimba and pad' },
] as const;

export function SettingsScreen({ onBack }: { onBack: () => void }) {
  const { settings } = useProgress();
  const [confirming, setConfirming] = useState(false);
  const muted = !settings.sound;

  const btn = (fn: () => void) => () => {
    audio.unlock();
    audio.play('button');
    fn();
  };

  return (
    <main className="screen settings-page">
      <TopBar left={<IconButton icon="back" label="Back" onClick={onBack} />} title={<h1>Settings</h1>} />
      <div className="settings-scroll">
        <section className="settings-section" aria-labelledby="set-audio">
          <h2 className="settings-section__title" id="set-audio">
            Audio
          </h2>
          <div className="setting">
            <div>
              <div className="setting__label">Sound</div>
              <div className="setting__desc">Master switch for all audio</div>
            </div>
            <Switch label="Sound" checked={settings.sound} onChange={(v) => progress.updateSettings({ sound: v })} />
          </div>
          <VolumeSlider label="Master" bus="master" value={settings.masterVolume} disabled={muted} onChange={(v) => progress.updateSettings({ masterVolume: v })} />
          <VolumeSlider label="Music" bus="music" value={settings.musicVolume} disabled={muted} onChange={(v) => progress.updateSettings({ musicVolume: v })} />
          <div className="tracks" role="radiogroup" aria-label="Music track">
            {TRACK_OPTIONS.map((t) => (
              <button
                key={t.id}
                role="radio"
                aria-checked={settings.musicTrack === t.id}
                className="track"
                onClick={btn(() => progress.updateSettings({ musicTrack: t.id, musicMuted: false }))}
              >
                <span className="track__name">{t.name}</span>
                <span className="track__desc">{t.desc}</span>
              </button>
            ))}
          </div>
          <VolumeSlider label="Effects" bus="sfx" value={settings.sfxVolume} disabled={muted} onChange={(v) => progress.updateSettings({ sfxVolume: v })} />
          <VolumeSlider label="Saw" bus="saw" value={settings.sawVolume} disabled={muted} onChange={(v) => progress.updateSettings({ sawVolume: v })} />
          <VolumeSlider label="Interface" bus="ui" value={settings.uiVolume} disabled={muted} onChange={(v) => progress.updateSettings({ uiVolume: v })} />
        </section>

        <section className="settings-section" aria-labelledby="set-feel">
          <h2 className="settings-section__title" id="set-feel">
            Feel
          </h2>
          <div className="setting">
            <div>
              <div className="setting__label">Haptics</div>
              <div className="setting__desc">Vibration on supported devices</div>
            </div>
            <Switch label="Haptics" checked={settings.haptics} onChange={(v) => progress.updateSettings({ haptics: v })} />
          </div>
          <div className="setting">
            <div>
              <div className="setting__label">Cut snapping</div>
              <div className="setting__desc">Lock cuts onto corners and pencil marks</div>
            </div>
            <Switch label="Cut snapping" checked={settings.cutSnapping} onChange={(v) => progress.updateSettings({ cutSnapping: v })} />
          </div>
        </section>

        <section className="settings-section" aria-labelledby="set-data">
          <h2 className="settings-section__title" id="set-data">
            Data
          </h2>
          {!confirming ? (
            <div className="sheet__actions" style={{ marginTop: 'var(--sp-3)' }}>
              <button className="btn btn-danger btn-block" onClick={btn(() => setConfirming(true))}>
                Reset progress
              </button>
            </div>
          ) : (
            <div className="confirm" role="alertdialog" aria-label="Confirm reset">
              <p>Erase all completed levels, stars and best scores? This can’t be undone.</p>
              <div className="sheet__row">
                <button className="btn btn-secondary" onClick={btn(() => setConfirming(false))}>
                  Cancel
                </button>
                <button
                  className="btn btn-danger"
                  onClick={btn(() => {
                    progress.resetProgress();
                    setConfirming(false);
                  })}
                >
                  Erase
                </button>
              </div>
            </div>
          )}
        </section>

        <p className="footnote">CUTWISE · progress and settings are saved on this device</p>
      </div>
    </main>
  );
}
