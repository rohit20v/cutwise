import { useId, useRef, useState, useSyncExternalStore } from 'react';
import { getColorSafe, setColorSafe, subscribeColorSafe } from '../../game/a11y/colorSafe';
import { getProvider, subscribeAds } from '../../game/ads/ads';
import { setAdsConsent } from '../../game/meta/account';
import { audio } from '../../game/audio/AudioManager';
import { lowPower, subscribePower, type BatterySaver } from '../../game/platform/power';
import { progress } from '../../game/progression/ProgressManager';
import { useDialog } from '../../hooks/useDialog';
import { useProgress } from '../../hooks/useStores';
import '../../styles/settings.css';
import { IconButton, Switch, TopBar } from '../components/Common';
import { setAssistedCutting, useAssistedCutting } from '../components/LiveRegion';
import { RadioCards } from '../components/RadioCards';
import { VolumeSlider } from '../components/SettingsSheet';

/** Labels only — the music code itself is loaded lazily by the audio engine. */
const TRACK_OPTIONS = [
  { id: 'sawdust', name: 'Sawdust', desc: 'Lo-fi electric piano' },
  { id: 'dusk', name: 'Dusk', desc: 'Ambient kalimba and pad' },
] as const;

const MOTION_OPTIONS = [
  { id: 'system', name: 'Match system', desc: 'Follow the device setting' },
  { id: 'reduce', name: 'Reduce', desc: 'No looping or moving effects' },
] as const;

const SAVER_OPTIONS: readonly { id: BatterySaver; name: string; desc: string }[] = [
  { id: 'auto', name: 'Auto', desc: 'Low battery or data saver' },
  { id: 'on', name: 'On', desc: 'Always save' },
  { id: 'off', name: 'Off', desc: 'Full effects' },
];

/** Reset confirmation: non-modal inline alert dialog; focus moves to the safe action and returns to "Reset progress". */
function ConfirmReset({ onCancel, onConfirm, play }: { onCancel: () => void; onConfirm: () => void; play: (fn: () => void) => () => void }) {
  const ref = useRef<HTMLDivElement>(null);
  const titleId = useId();
  const textId = useId();
  useDialog(ref, { onEscape: onCancel, modal: false, initialFocus: '[data-autofocus]' });
  return (
    <div ref={ref} className="confirm dialog" role="alertdialog" aria-labelledby={titleId} aria-describedby={textId} tabIndex={-1}>
      <h3 id={titleId} className="sr-only">
        Confirm reset
      </h3>
      <p id={textId}>Erase all completed levels, stars and best scores? This can’t be undone.</p>
      <div className="sheet__row">
        <button className="btn btn-secondary" data-autofocus onClick={play(onCancel)}>
          Cancel
        </button>
        <button className="btn btn-danger" onClick={play(onConfirm)}>
          Erase
        </button>
      </div>
    </div>
  );
}

export function SettingsScreen({ onBack }: { onBack: () => void }) {
  const { settings, meta } = useProgress();
  const adsActive = useSyncExternalStore(subscribeAds, getProvider).name !== 'none';
  const [confirming, setConfirming] = useState(false);
  const muted = !settings.sound;
  const assisted = useAssistedCutting();
  const colorSafe = useSyncExternalStore(subscribeColorSafe, getColorSafe, () => false);
  const saving = useSyncExternalStore(subscribePower, lowPower);
  const btn =
    <A extends unknown[]>(fn: (...a: A) => void) =>
    (...a: A) => {
      audio.unlock();
      audio.play('button');
      fn(...a);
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
          <RadioCards
            label="Music track"
            options={TRACK_OPTIONS}
            value={settings.musicTrack}
            onChange={btn((id) => progress.updateSettings({ musicTrack: id, musicMuted: false }))}
          />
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

        <section className="settings-section" aria-labelledby="set-perf">
          <h2 className="settings-section__title" id="set-perf">
            Performance
          </h2>
          <div className="setting">
            <div>
              <div className="setting__label" id="saver-label">
                Battery saver
              </div>
              <div className="setting__desc">Fewer effects, no celebration burst and no music. Sound effects stay.</div>
            </div>
          </div>
          <RadioCards
            three
            labelledBy="saver-label"
            describedBy="saver-status"
            options={SAVER_OPTIONS}
            value={settings.batterySaver}
            onChange={btn((id) => progress.updateSettings({ batterySaver: id }))}
          />
          <p className="setting__desc" id="saver-status" role="status">
            {saving ? 'Battery saver is active. Music paused to save battery.' : ''}
          </p>
        </section>

        <section className="settings-section" aria-labelledby="set-access">
          <h2 className="settings-section__title" id="set-access">
            Accessibility
          </h2>
          <div className="setting">
            <div>
              <div className="setting__label">Assisted cutting</div>
              <div className="setting__desc">Adds a “Saw along hint line” button, so a cut needs no dragging. Use with Hint.</div>
            </div>
            <Switch label="Assisted cutting" checked={assisted} onChange={setAssistedCutting} />
          </div>
          <div className="setting">
            <div>
              <div className="setting__label">Colour-safe board</div>
              <div className="setting__desc">Adds hatching, ✓ marks and heavier outlines, and uses blue and orange instead of green and red.</div>
            </div>
            <Switch label="Colour-safe board" checked={colorSafe} onChange={setColorSafe} />
          </div>
          <div className="setting">
            <div>
              <div className="setting__label" id="motion-label">
                Motion
              </div>
              <div className="setting__desc">Reduce stops the looping plank, falling snow and slide transitions. Match system follows your device.</div>
            </div>
          </div>
          <RadioCards labelledBy="motion-label" options={MOTION_OPTIONS} value={settings.motion} onChange={btn((id) => progress.updateSettings({ motion: id }))} />
          <p className="setting__desc" style={{ marginTop: 'var(--sp-3)' }}>
            Each level has keyboard instructions on its board.
          </p>
        </section>

        {adsActive && (
          <section className="settings-section" aria-labelledby="set-ads">
            <h2 className="settings-section__title" id="set-ads">
              Ads
            </h2>
            <p className="setting__desc">
              Ads are optional: you can watch one to get extra hints or try some themes.
            </p>
            <div className="setting">
              <div>
                <div className="setting__label">Personalised ads</div>
                <div className="setting__desc">Allow ads tailored to your interests. Off by default; without it you see non-personalised ads.</div>
              </div>
              <Switch label="Personalised ads" checked={meta.adsConsent} onChange={setAdsConsent} />
            </div>
            <div className="sheet__actions" style={{ marginTop: 'var(--sp-3)' }}>
              <button className="btn btn-secondary btn-block" disabled>
                Remove ads — coming soon
              </button>
            </div>
          </section>
        )}

        <section className="settings-section" aria-labelledby="set-data">
          <h2 className="settings-section__title" id="set-data">
            Data
          </h2>
          <div className="sheet__actions" style={{ marginTop: 'var(--sp-3)' }}>
            <button className="btn btn-danger btn-block" aria-expanded={confirming} onClick={btn(() => setConfirming(true))}>
              Reset progress
            </button>
          </div>
          {confirming && (
            <ConfirmReset
              onCancel={() => setConfirming(false)}
              play={btn}
              onConfirm={() => {
                progress.resetProgress();
                setConfirming(false);
              }}
            />
          )}
        </section>

        <p className="footnote">CUTWISE · progress and settings are saved on this device</p>
      </div>
    </main>
  );
}
