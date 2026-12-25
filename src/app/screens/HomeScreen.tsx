import { useMemo } from 'react';
import { getLevel, levelLabel } from '../../game/levels/levelRegistry';
import { progress } from '../../game/progression/ProgressManager';
import { generateWoodCanvas } from '../../game/rendering/woodTextures';
import { useProgress } from '../../hooks/useStores';
import { audio } from '../../game/audio/AudioManager';
import { IconButton, Wordmark } from '../components/Common';

export function HomeScreen({ onPlay, onLevels, onSettings }: { onPlay: (id: string) => void; onLevels: () => void; onSettings: () => void }) {
  const data = useProgress();
  const nextId = useMemo(() => progress.nextPlayable(), [data]);
  const next = getLevel(nextId)!;
  const started = progress.completedCount() > 0;
  const wood = useMemo(() => {
    try {
      return generateWoodCanvas('oak', 512, 48).toDataURL('image/jpeg', 0.85);
    } catch {
      return '';
    }
  }, []);
  const plankStyle = wood ? { backgroundImage: `url(${wood})` } : { background: 'var(--oak)' };

  return (
    <main className="screen home">
      <div className="home__top">
        <IconButton icon="settings" label="Settings" onClick={onSettings} />
      </div>

      <div className="home__hero">
        <h1 className="home__title">
          <Wordmark />
        </h1>
        <div className="home__tagline">Cut smart. Waste less.</div>
        <div className="home__plank" aria-hidden="true">
          <div className="home__plank-piece home__plank-piece--a" style={plankStyle} />
          <div className="home__plank-piece home__plank-piece--b" style={plankStyle} />
        </div>
      </div>

      <div className="home__actions">
        <div className="home__stats tabular">
          <span>
            <strong>{progress.completedCount()}</strong> / {progress.levelCount} levels
          </span>
          <span>
            <strong>{progress.totalStars()}</strong> / {progress.levelCount * 3} stars
          </span>
        </div>
        <button
          className="btn btn-primary btn-block home__continue"
          onClick={() => {
            audio.unlock();
            audio.play('button');
            onPlay(nextId);
          }}
        >
          {started ? 'Continue' : 'Start'}
          <small>
            Level {levelLabel(nextId)} · {next.name}
          </small>
        </button>
        <button
          className="btn btn-secondary btn-block"
          onClick={() => {
            audio.unlock();
            audio.play('button');
            onLevels();
          }}
        >
          All levels
        </button>
      </div>
    </main>
  );
}
