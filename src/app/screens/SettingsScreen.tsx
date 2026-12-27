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
import { VolumeSlider } from '../components/SettingsSheet';

/** Labels only — the music code itself is loaded lazily by the audio engine. */
const TRACK_OPTIONS = [
  { id: 'sawdust', name: 'Sawdust', desc: 'Lo-fi electric piano' },
  { id: 'dusk', name: 'Dusk', desc: 'Ambient kalimba and pad' },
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
  const trackRefs = useRef<(HTMLButtonElement | null)[]>([]);
  const chooseTrack = (i: number) => {
    const t = TRACK_OPTIONS[(i + TRACK_OPTIONS.length) % TRACK_OPTIONS.length];
    progress.updateSettings({ musicTrack: t.id, musicMuted: false });
    trackRefs.current[TRACK_OPTIONS.indexOf(t)]?.focus();
  };

  const saving = useSyncExternalStore(subscribePower, lowPower);
  const saverRefs = useRef<(HTMLButtonElement | null)[]>([]);
  const chooseSaver = (i: number) => {
    const k = (i + SAVER_OPTIONS.length) % SAVER_OPTIONS.length;
    progress.updateSettings({ batterySaver: SAVER_OPTIONS[k].id });
    saverRefs.current[k]?.focus();
  };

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
            {TRACK_OPTIONS.map((t, i) => (
              <button
                key={t.id}
                ref={(el) => {
                  trackRefs.current[i] = el;
                }}
                type="button"
                role="radio"
                aria-checked={settings.musicTrack === t.id}
                tabIndex={settings.musicTrack === t.id ? 0 : -1}
                className="track"
                onClick={btn(() => progress.updateSettings({ musicTrack: t.id, musicMuted: false }))}
                onKeyDown={(e) => {
                  const d = e.key === 'ArrowRight' || e.key === 'ArrowDown' ? 1 : e.key === 'ArrowLeft' || e.key === 'ArrowUp' ? -1 : 0;
                  if (!d) return;
                  e.preventDefault();
                  chooseTrack(i + d);
                }}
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
          <div className="tracks tracks--3" role="radiogroup" aria-labelledby="saver-label" aria-describedby="saver-status">
            {SAVER_OPTIONS.map((o, i) => (
              <button
                key={o.id}
                ref={(el) => {
                  saverRefs.current[i] = el;
                }}
                type="button"
                role="radio"
                aria-checked={settings.batterySaver === o.id}
                tabIndex={settings.batterySaver === o.id ? 0 : -1}
                className="track"
                onClick={btn(() => progress.updateSettings({ batterySaver: o.id }))}
                onKeyDown={(e) => {
                  const d = e.key === 'ArrowRight' || e.key === 'ArrowDown' ? 1 : e.key === 'ArrowLeft' || e.key === 'ArrowUp' ? -1 : 0;
                  if (!d) return;
                  e.preventDefault();
                  chooseSaver(i + d);
                }}
              >
                <span className="track__name">{o.name}</span>
                <span className="track__desc">{o.desc}</span>
              </button>
            ))}
          </div>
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
          <p className="setting__desc" style={{ marginTop: 'var(--sp-3)' }}>
            Each level has keyboard instructions on its board. Motion follows your system “reduce motion” setting.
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
