import { useMemo } from 'react';
import { audio } from '../../game/audio/AudioManager';
import { chapters, LEVELS, LOG_LEVELS, levelIndex } from '../../game/levels/levelRegistry';
import { LOG_TRACK, type LevelDef } from '../../game/levels/levelTypes';
import { progress } from '../../game/progression/ProgressManager';
import { useProgress } from '../../hooks/useStores';
import { DifficultyCurve, DifficultyMeter, IconButton, Silhouette, Stars, TopBar } from '../components/Common';
import { Icon } from '../components/Icon';
import { Medal } from '../components/Medal';

export function LevelSelectScreen({ onBack, onPlay }: { onBack: () => void; onPlay: (id: string) => void }) {
  const data = useProgress();
  const current = progress.nextPlayable();
  const groups = useMemo(() => chapters(), []);
  const difficulties = useMemo(() => LEVELS.map((l) => l.difficulty), []);
  const done = useMemo(() => progress.completedCount(), [data]);

  /** `label` is "12" (campaign) or "L3" (round logs); shown zero-padded for campaign levels. */
  const renderTile = (l: LevelDef, label: string) => {
    const lp = progress.level(l.id);
    const unlocked = progress.isUnlocked(l.id);
    return (
      <button
        key={l.id}
        className={`level-tile ${unlocked ? '' : 'level-tile--locked'} ${l.id === current ? 'level-tile--current' : ''}`}
        disabled={!unlocked}
        aria-label={`Level ${label}, ${l.name}${unlocked ? '' : ', locked'}${lp.completed ? `, ${lp.stars} stars` : ''}${lp.underPar ? ', under par' : ''}`}
        aria-current={l.id === current ? 'true' : undefined}
        onClick={() => {
          audio.unlock();
          audio.play('button');
          onPlay(l.id);
        }}
      >
        <span className="level-tile__top">
          <span className="level-tile__num tabular">{/^\d+$/.test(label) ? label.padStart(2, '0') : label}</span>
          <DifficultyMeter value={l.difficulty} label={false} />
        </span>
        <span className="level-tile__shape">
          {unlocked ? (
            <Silhouette polys={l.target} color={lp.completed ? 'var(--oak)' : 'var(--text-3)'} />
          ) : (
            <Icon name="lock" size={22} />
          )}
        </span>
        <span className="level-tile__name">{l.name}</span>
        {lp.underPar ? (
          <span className="level-tile__stars">
            <Stars count={lp.stars} />
            <Medal size="sm" decorative />
          </span>
        ) : (
          <Stars count={lp.stars} />
        )}
      </button>
    );
  };
  const logsUnlocked = progress.isUnlocked(LOG_LEVELS[0]?.id ?? '');

  return (
    <main className="screen levels">
      <TopBar left={<IconButton icon="back" label="Back" onClick={onBack} />} title={<h1>Levels</h1>} />
      <div className="levels__summary tabular">
        <Icon name="star" filled size={16} className="on" />
        <span className="sr-only">Stars: </span>
        {progress.totalStars()} / {progress.levelCount * 3}
        {progress.underParCount() > 0 && (
          <span className="levels__medals">
            <Medal size="sm" decorative />
            {progress.underParCount()} {progress.underParCount() === 1 ? 'medal' : 'medals'}
          </span>
        )}
      </div>
      <div className="levels__curve">
        <DifficultyCurve values={difficulties} current={levelIndex(current)} done={done} />
        <div className="levels__curve-axis" aria-hidden="true">
          <span>Easy</span>
          <span>Difficulty</span>
          <span>Hard</span>
        </div>
      </div>
      <div className="levels__scroll">
        {groups.map(({ chapter, levels }) => {
          const completed = levels.filter((l) => progress.level(l.id).completed).length;
          return (
            <section key={chapter.id} className="category">
              <div className="category__head">
                <div>
                  <h2>{chapter.title}</h2>
                  <p className="category__blurb">{chapter.blurb}</p>
                </div>
                <span className="eyebrow tabular">
                  {completed}/{levels.length}
                </span>
              </div>
              <div className="level-grid">
                {levels.map((l) => renderTile(l, String(LEVELS.indexOf(l) + 1)))}
              </div>
            </section>
          );
        })}
        {LOG_LEVELS.length > 0 && (
          <section className="category category--logs">
            <div className="category__head">
              <div>
                <h2>{LOG_TRACK.title}</h2>
                <p className="category__blurb">
                  {logsUnlocked ? LOG_TRACK.blurb : `Unlocks after level ${LEVELS.findIndex((l) => l.id === LOG_TRACK.unlockAfter) + 1}`}
                </p>
              </div>
              <span className="eyebrow tabular">
                {LOG_LEVELS.filter((l) => progress.level(l.id).completed).length}/{LOG_LEVELS.length}
              </span>
            </div>
            <div className="level-grid">{LOG_LEVELS.map((l, i) => renderTile(l, `L${i + 1}`))}</div>
          </section>
        )}
      </div>
    </main>
  );
}
