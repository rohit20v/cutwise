import { useState } from 'react';
import { audio } from '../../game/audio/AudioManager';
import { progress } from '../../game/progression/ProgressManager';
import { useProgress } from '../../hooks/useStores';
import { IconButton, Switch } from './Common';

export interface InGameActions {
  onRestart: () => void;
  onQuit: () => void;
}

export function SettingsSheet({ onClose, inGame }: { onClose: () => void; inGame?: InGameActions }) {
  const { settings } = useProgress();
  const [confirming, setConfirming] = useState(false);

  const btn = (fn: () => void) => () => {
    audio.unlock();
    audio.play('button');
    fn();
  };

  return (
    <div className="scrim" onClick={onClose}>
      <div className="sheet" role="dialog" aria-modal="true" aria-label={inGame ? 'Paused' : 'Settings'} onClick={(e) => e.stopPropagation()}>
        <div className="sheet__head">
          <h2>{inGame ? 'Paused' : 'Settings'}</h2>
          <IconButton icon="close" label="Close" onClick={onClose} />
        </div>

        {inGame && (
          <div className="sheet__actions" style={{ marginTop: 0, marginBottom: 16 }}>
            <button className="btn btn-primary btn-block" onClick={btn(onClose)}>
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
        )}

        <div className="setting">
          <div>
            <div className="setting__label">Sound</div>
            <div className="setting__desc">Saw, wood and success sounds</div>
          </div>
          <Switch label="Sound" checked={settings.sound} onChange={(v) => progress.updateSettings({ sound: v })} />
        </div>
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

        {!inGame && (
          <>
            {!confirming ? (
              <div className="sheet__actions">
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
          </>
        )}
        <p className="footnote">CUTWISE · progress is saved on this device</p>
      </div>
    </div>
  );
}
