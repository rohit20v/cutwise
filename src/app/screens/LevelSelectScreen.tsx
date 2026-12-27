import { useEffect, useMemo, useRef, useState, type KeyboardEvent } from 'react';
import { DEV_UNLOCK_ALL } from '../../dev';
import { audio } from '../../game/audio/AudioManager';
import { rankForXp, type TrackId } from '../../game/meta/rank';
import { bossChapter, chapters, CAMPAIGN_INFO, LOG_INFO, levelIndex, levelInfo, WORKSHOP_INFO, workshopUnlocked } from '../../game/levels/levelIndex';
import { LOG_TRACK, WORKSHOP_TRACK, type LevelInfo } from '../../game/levels/levelTypes';
import { progress } from '../../game/progression/ProgressManager';
import { useLevels } from '../../hooks/useLevels';
import { useProgress } from '../../hooks/useStores';
import { DifficultyCurve, DifficultyMeter, IconButton, Silhouette, Stars, TopBar } from '../components/Common';
import { Icon } from '../components/Icon';
import { Medal } from '../components/Medal';

export function LevelSelectScreen({ initialTrack, onBack, onPlay }: { initialTrack?: TrackId; onBack: () => void; onPlay: (id: string) => void }) {
  const data = useProgress();
  // Names, order and locks come from the index; thumbnails need the full data (a lazy chunk, preloaded when idle).
  const full = useLevels();
  const [track, setTrack] = useState<TrackId>(initialTrack ?? 'campaign');
  const tabRefs = useRef<(HTMLButtonElement | null)[]>([]);
  const current = progress.nextPlayable();
  const groups = useMemo(() => chapters(), []);
  const difficulties = useMemo(() => CAMPAIGN_INFO.map((l) => l.difficulty), []);
  const done = useMemo(() => progress.completedCount(), [data]);
  const rank = rankForXp(data.meta.xp);
  const completed = (id: string) => progress.level(id).completed;

  /** `label` is "12" (campaign) or "L3" (round logs); shown zero-padded for campaign levels. */
  const renderTile = (l: LevelInfo, label: string) => {
    const lp = progress.level(l.id);
    const unlocked = DEV_UNLOCK_ALL || (workshopUnlocked(l.id, rank, completed) ?? progress.isUnlocked(l.id));
    const needsRank = !unlocked && l.rank > rank ? l.rank : 0;
    const boss = bossChapter(l.id);
    const stamped = data.meta.stamps.includes(l.id);
    const thumb = full?.getLevel(l.id);
    return (
      <button
        key={l.id}
        className={`level-tile ${boss ? 'level-tile--boss' : ''} ${unlocked ? '' : 'level-tile--locked'} ${l.id === current ? 'level-tile--current' : ''}`}
        disabled={!unlocked}
        aria-label={`Level ${label}, ${l.name}${boss ? ', boss plank' : ''}${unlocked ? '' : ', locked'}${needsRank ? `, reach rank ${needsRank} in the Workshop` : ''}${lp.completed ? `, ${lp.stars} stars` : ''}${lp.underPar ? ', under par' : ''}${stamped ? ', Master Craftsman stamp earned' : ''}`}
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
          {!unlocked ? <Icon name="lock" size={22} /> : thumb && <Silhouette polys={thumb.target} color={lp.completed ? 'var(--oak)' : 'var(--text-3)'} />}
        </span>
        <span className="level-tile__name">{l.name}</span>
        <span className="level-tile__stars">
          <Stars count={lp.stars} />
          {lp.underPar && <Medal size="sm" decorative />}
          {stamped && (
            <span className="level-tile__stamp" aria-hidden="true">
              <Icon name="stamp" size={14} />
            </span>
          )}
        </span>
      </button>
    );
  };
  const logsUnlocked = progress.isUnlocked(LOG_INFO[0]?.id ?? '');
  const workshopOpen = rank >= WORKSHOP_TRACK.rank;
  const toolRanks = [...new Set(WORKSHOP_INFO.map((l) => l.rank))].filter((r) => r > rank);
  const logsAfter = levelIndex(LOG_TRACK.unlockAfter) + 1;
  const solvedIn = (levels: readonly LevelInfo[]) => levels.filter((l) => completed(l.id)).length;

  // Opening a side track counts as seeing what it unlocked (clears its "New" badge).
  useEffect(() => {
    if (track !== 'campaign') progress.markTrackSeen(track);
  }, [track, data.meta.xp]);

  const tabs: { id: TrackId; label: string; lock: string; sub: string }[] = [
    { id: 'campaign' as const, label: 'Campaign', lock: '', sub: `${solvedIn(CAMPAIGN_INFO)}/${CAMPAIGN_INFO.length}` },
    ...(LOG_INFO.length ? [{ id: 'logs' as const, label: LOG_TRACK.title, lock: logsUnlocked ? '' : `Level ${logsAfter}`, sub: `${solvedIn(LOG_INFO)}/${LOG_INFO.length}` }] : []),
    ...(WORKSHOP_INFO.length ? [{ id: 'workshop' as const, label: WORKSHOP_TRACK.title, lock: workshopOpen ? '' : `Rank ${WORKSHOP_TRACK.rank}`, sub: `${solvedIn(WORKSHOP_INFO)}/${WORKSHOP_INFO.length}` }] : []),
  ];
  const fresh: TrackId[] = progress.newTracks();

  const onTabKey = (e: KeyboardEvent, i: number) => {
    const to = e.key === 'ArrowRight' ? i + 1 : e.key === 'ArrowLeft' ? i - 1 : e.key === 'Home' ? 0 : e.key === 'End' ? tabs.length - 1 : null;
    if (to === null) return;
    e.preventDefault();
    const n = (to + tabs.length) % tabs.length;
    setTrack(tabs[n].id);
    tabRefs.current[n]?.focus();
  };

  return (
    <main className="screen levels">
      <TopBar left={<IconButton icon="back" label="Back" onClick={onBack} />} title={<h1>Levels</h1>} />
      {tabs.length > 1 && (
        <div className="level-tabs" role="tablist" aria-label="Level tracks">
          {tabs.map((t, i) => (
            <button
              key={t.id}
              ref={(el) => {
                tabRefs.current[i] = el;
              }}
              type="button"
              role="tab"
              id={`levels-tab-${t.id}`}
              aria-selected={track === t.id}
              aria-controls={track === t.id ? 'levels-panel' : undefined}
              tabIndex={track === t.id ? 0 : -1}
              onClick={() => setTrack(t.id)}
              onKeyDown={(e) => onTabKey(e, i)}
            >
              <span className="level-tabs__label">{t.label}</span>
              <span className="level-tabs__sub tabular">
                {t.lock ? (
                  <>
                    <Icon name="lock" size={12} /> {t.lock}
                    <span className="sr-only"> needed, locked</span>
                  </>
                ) : fresh.includes(t.id) && track !== t.id ? (
                  <span className="badge-new">New</span>
                ) : (
                  <>
                    {t.sub}
                    <span className="sr-only"> solved</span>
                  </>
                )}
              </span>
            </button>
          ))}
        </div>
      )}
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
      {track === 'campaign' && (
        <div className="levels__curve">
          <DifficultyCurve values={difficulties} current={levelIndex(current)} done={done} />
          <div className="levels__curve-axis" aria-hidden="true">
            <span>Easy</span>
            <span>Difficulty</span>
            <span>Hard</span>
          </div>
        </div>
      )}
      <div className="levels__scroll" role={tabs.length > 1 ? 'tabpanel' : undefined} id="levels-panel" aria-busy={!full} aria-labelledby={tabs.length > 1 ? `levels-tab-${track}` : undefined} tabIndex={0}>
        {track === 'campaign' &&
          groups.map(({ chapter, levels }, n) => {
            const solved = levels.filter((l) => progress.level(l.id).completed).length;
            const stars = levels.reduce((sum, l) => sum + progress.level(l.id).stars, 0);
            const open = progress.isUnlocked(levels[0].id);
            const prevBoss = n > 0 ? levelInfo(groups[n - 1].chapter.boss) : undefined;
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
                <div className="level-grid">{levels.map((l, i) => renderTile(l, String(chapter.from + i)))}</div>
              </section>
            );
          })}
        {track === 'logs' && (
          <section className="category category--logs" aria-labelledby="logs-track-title">
            <div className="category__head">
              <div>
                <h2 id="logs-track-title">{LOG_TRACK.title}</h2>
                <p className="category__blurb">{logsUnlocked ? LOG_TRACK.blurb : `Unlocks after level ${logsAfter}`}</p>
              </div>
              <span className="eyebrow tabular">
                {solvedIn(LOG_INFO)}/{LOG_INFO.length}
              </span>
            </div>
            <div className="level-grid">{LOG_INFO.map((l, i) => renderTile(l, `L${i + 1}`))}</div>
          </section>
        )}
        {track === 'workshop' && (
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
                {solvedIn(WORKSHOP_INFO)}/{WORKSHOP_INFO.length}
              </span>
            </div>
            <div className="level-grid">{WORKSHOP_INFO.map((l, i) => renderTile(l, `W${i + 1}`))}</div>
          </section>
        )}
      </div>
    </main>
  );
}
