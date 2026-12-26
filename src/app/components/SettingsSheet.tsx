import { useId, useRef, type CSSProperties } from 'react';
import { audio, type Bus } from '../../game/audio/AudioManager';
import { progress } from '../../game/progression/ProgressManager';
import { useDialog } from '../../hooks/useDialog';
import { useExit } from '../../hooks/useExit';
import { useProgress } from '../../hooks/useStores';
import '../../styles/settings.css';
import { IconButton, Switch } from './Common';

export interface InGameActions {
  onRestart: () => void;
  onQuit: () => void;
}

/** Large-touch-target volume slider; plays a preview when the gesture ends. */
export function VolumeSlider({
  label,
  value,
  bus,
  disabled,
  onChange,
}: {
  label: string;
  value: number;
  bus: Bus;
  disabled?: boolean;
  onChange: (v: number) => void;
}) {
  const pct = Math.round(value * 100);
  const preview = () => {
    if (!disabled) audio.preview(bus);
  };
  return (
    <div className={`vol ${disabled ? 'vol--off' : ''}`}>
      <span className="vol__label">{label}</span>
      <span className="vol__value" aria-hidden="true">
        {pct}%
      </span>
      <input
        className="range vol__range"
        type="range"
        min={0}
        max={100}
        step={1}
        value={pct}
        disabled={disabled}
        aria-label={`${label} volume`}
        aria-valuetext={`${pct}%`}
        style={{ '--fill': `${pct}%` } as CSSProperties}
        onChange={(e) => onChange(Number(e.target.value) / 100)}
        onPointerUp={preview}
        onKeyUp={preview}
      />
    </div>
  );
}

export function SettingsSheet({ onClose: onClosed, inGame }: { onClose: () => void; inGame: InGameActions }) {
  const { ref: scrim, close: onClose } = useExit(onClosed);
  const { settings } = useProgress();
  const ref = useRef<HTMLDivElement>(null);
  const titleId = useId();
  useDialog(ref, { onEscape: onClose, initialFocus: '[data-autofocus]' });
  const btn = (fn: () => void) => () => {
    audio.unlock();
    audio.play('button');
    fn();
  };

  return (
    <div ref={scrim} className="scrim" onClick={onClose}>
      <div ref={ref} className="sheet dialog" role="dialog" aria-modal="true" aria-labelledby={titleId} tabIndex={-1} onClick={(e) => e.stopPropagation()}>
        <div className="sheet__head">
          <h2 id={titleId}>Paused</h2>
          <IconButton icon="close" label="Close" onClick={onClose} />
        </div>

        <div className="sheet__actions" style={{ marginTop: 0, marginBottom: 16 }}>
            <button className="btn btn-primary btn-block" data-autofocus onClick={btn(onClose)}>
              Resume
            </button>
            <div className="sheet__row">
              <button className="btn btn-secondary" onClick={btn(inGame.onRestart)}>
                Restart level
              </button>
              <button className="btn btn-secondary" onClick={btn(inGame.onQuit)}>
                All levels
              </button>
            </div>
        </div>

        <div className="setting">
          <div className="setting__label">Sound</div>
          <Switch label="Sound" checked={settings.sound} onChange={(v) => progress.updateSettings({ sound: v })} />
        </div>
        <VolumeSlider
          label="Volume"
          bus="master"
          value={settings.masterVolume}
          disabled={!settings.sound}
          onChange={(v) => progress.updateSettings({ masterVolume: v })}
        />
        <VolumeSlider
          label="Music"
          bus="music"
          value={settings.musicVolume}
          disabled={!settings.sound}
          onChange={(v) => progress.updateSettings({ musicVolume: v })}
        />
        <p className="footnote">More options in Settings on the home screen</p>
      </div>
    </div>
  );
}
