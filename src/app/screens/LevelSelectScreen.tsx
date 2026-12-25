import { audio } from '../../game/audio/AudioManager';
import { CATEGORY_ORDER, LEVELS } from '../../game/levels/levelRegistry';
import { CATEGORY_INFO } from '../../game/levels/levelTypes';
import { progress } from '../../game/progression/ProgressManager';
import { useProgress } from '../../hooks/useStores';
import { IconButton, Silhouette, Stars, TopBar } from '../components/Common';
import { Icon } from '../components/Icon';

export function LevelSelectScreen({ onBack, onPlay }: { onBack: () => void; onPlay: (id: string) => void }) {
  useProgress();
  const current = progress.nextPlayable();

  return (
    <main className="screen levels">
      <TopBar
        left={<IconButton icon="back" label="Back" onClick={onBack} />}
        title={<h1>Levels</h1>}
      />
      <div className="levels__summary tabular">
        <Icon name="star" filled size={16} className="on" />
        {progress.totalStars()} / {LEVELS.length * 3}
      </div>
      <div className="levels__scroll">
        {CATEGORY_ORDER.map((cat) => {
          const levels = LEVELS.filter((l) => l.category === cat);
          const done = levels.filter((l) => progress.level(l.id).completed).length;
          return (
            <section key={cat} className="category">
              <div className="category__head">
                <div>
                  <h2>{CATEGORY_INFO[cat].title}</h2>
                  <p className="category__blurb">{CATEGORY_INFO[cat].blurb}</p>
                </div>
                <span className="eyebrow tabular">
                  {done}/{levels.length}
                </span>
              </div>
              <div className="level-grid">
                {levels.map((l) => {
                  const n = LEVELS.indexOf(l) + 1;
                  const lp = progress.level(l.id);
                  const unlocked = progress.isUnlocked(l.id);
                  return (
                    <button
                      key={l.id}
                      className={`level-tile ${unlocked ? '' : 'level-tile--locked'} ${l.id === current ? 'level-tile--current' : ''}`}
                      disabled={!unlocked}
                      aria-label={`Level ${n}, ${l.name}${unlocked ? '' : ', locked'}${lp.completed ? `, ${lp.stars} stars` : ''}`}
                      onClick={() => {
                        audio.unlock();
                        audio.play('button');
                        onPlay(l.id);
                      }}
                    >
                      <span className="level-tile__num tabular">{String(n).padStart(2, '0')}</span>
                      <span className="level-tile__shape">
                        {unlocked ? (
                          <Silhouette polys={l.target} color={lp.completed ? 'var(--oak)' : 'var(--text-3)'} />
                        ) : (
                          <Icon name="lock" size={22} />
                        )}
                      </span>
                      <span className="level-tile__name">{l.name}</span>
                      <Stars count={lp.stars} />
                    </button>
                  );
                })}
              </div>
            </section>
          );
        })}
      </div>
    </main>
  );
}
