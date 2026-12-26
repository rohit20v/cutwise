import { useMemo } from 'react';
import { audio } from '../../game/audio/AudioManager';
import { rankForXp } from '../../game/meta/rank';
import { bossChapter, chapters, getLevel, LEVELS, LOG_LEVELS, levelIndex, requiredRank, WORKSHOP_LEVELS, workshopUnlocked } from '../../game/levels/levelRegistry';
import { LOG_TRACK, WORKSHOP_TRACK, type LevelDef } from '../../game/levels/levelTypes';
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
  const rank = rankForXp(data.meta.xp);
  const completed = (id: string) => progress.level(id).completed;

  /** `label` is "12" (campaign) or "L3" (round logs); shown zero-padded for campaign levels. */
  const renderTile = (l: LevelDef, label: string) => {
    const lp = progress.level(l.id);
    const unlocked = workshopUnlocked(l.id, rank, completed) ?? progress.isUnlocked(l.id);
    const needsRank = !unlocked && requiredRank(l) > rank ? requiredRank(l) : 0;
    const boss = bossChapter(l.id);
    return (
      <button
        key={l.id}
        className={`level-tile ${boss ? 'level-tile--boss' : ''} ${unlocked ? '' : 'level-tile--locked'} ${l.id === current ? 'level-tile--current' : ''}`}
        disabled={!unlocked}
        aria-label={`Level ${label}, ${l.name}${boss ? ', boss plank' : ''}${unlocked ? '' : ', locked'}${needsRank ? `, reach rank ${needsRank} in the Workshop` : ''}${lp.completed ? `, ${lp.stars} stars` : ''}${lp.underPar ? ', under par' : ''}`}
        aria-current={l.id === current ? 'true' : undefined}
        onClick={() => {
          audio.unlock();
          audio.play('button');
          onPlay(l.id);
        }}
      >
        <span className="level-tile__top">
          <span className="level-tile__num tabular">{/^\d+$/.test(label) ? label.padStart(2, '0') : label}</span>
          {boss && (
            <span className="level-tile__boss" aria-hidden="true">
              <Icon name="trophy" size={14} /> Boss plank
            </span>
          )}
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
  const workshopOpen = rank >= WORKSHOP_TRACK.rank;
  const toolRanks = [...new Set(WORKSHOP_LEVELS.map(requiredRank))].filter((r) => r > rank);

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
        {groups.map(({ chapter, levels }, n) => {
          const solved = levels.filter((l) => progress.level(l.id).completed).length;
          const stars = levels.reduce((sum, l) => sum + progress.level(l.id).stars, 0);
          const open = progress.isUnlocked(levels[0].id);
          const prevBoss = n > 0 ? getLevel(groups[n - 1].chapter.boss) : undefined;
          return (
            <section key={chapter.id} className="category" aria-labelledby={`chapter-${chapter.id}`}>
              <div className="category__head">
                <div>
                  <div className="eyebrow tabular">Chapter {n + 1}</div>
                  <h2 id={`chapter-${chapter.id}`}>{chapter.title}</h2>
                  <p className="category__blurb">{open || !prevBoss ? chapter.blurb : `Opens after the boss plank, ${prevBoss.name}`}</p>
                </div>
                <span className="category__count tabular">
                  <span>
                    {solved}/{levels.length}
                    <span className="sr-only"> solved</span>
                  </span>
                  <span className="category__stars">
                    <Icon name="star" filled size={12} className="on" />
                    {stars}/{levels.length * 3}
                    <span className="sr-only"> stars</span>
                  </span>
                </span>
              </div>
              <div className="level-grid">{levels.map((l) => renderTile(l, String(LEVELS.indexOf(l) + 1)))}</div>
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
        {WORKSHOP_LEVELS.length > 0 && (
          <section className="category category--workshop" aria-labelledby="workshop-track-title">
            <div className="category__head">
              <div>
                <h2 id="workshop-track-title">{WORKSHOP_TRACK.title}</h2>
                <p className="category__blurb">
                  {workshopOpen
                    ? `${WORKSHOP_TRACK.blurb}${toolRanks.length ? `. More at rank ${toolRanks.join(' and ')}` : ''}`
                    : `Reach rank ${WORKSHOP_TRACK.rank} in the Workshop`}
                </p>
              </div>
              <span className="eyebrow tabular">
                {WORKSHOP_LEVELS.filter((l) => completed(l.id)).length}/{WORKSHOP_LEVELS.length}
              </span>
            </div>
            <div className="level-grid">{WORKSHOP_LEVELS.map((l, i) => renderTile(l, `W${i + 1}`))}</div>
          </section>
        )}
      </div>
    </main>
  );
}
