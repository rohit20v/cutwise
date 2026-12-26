import { ACHIEVEMENTS } from '../../../game/meta/achievements';
import type { MetaState } from '../../../game/meta/state';
import { Icon } from '../Icon';

const fmt = (iso: string) => new Date(`${iso}T00:00:00`).toLocaleDateString(undefined, { day: 'numeric', month: 'short', year: 'numeric' });

export function AchievementsTab({ meta }: { meta: MetaState }) {
  const done = ACHIEVEMENTS.filter((a) => a.id in meta.achievements).length;
  return (
    <>
      <h2 className="sr-only">Achievements</h2>
      <p className="ws-lede">
        {done} of {ACHIEVEMENTS.length} unlocked
      </p>
      <ul className="ws-list ws-list--grid">
        {ACHIEVEMENTS.map((a) => {
          const date = meta.achievements[a.id] as string | undefined;
          return (
            <li key={a.id} className="ws-card ws-card--ach" data-locked={!date || undefined}>
              <span className="ws-badge" aria-hidden="true">
                <Icon name={date ? 'trophy' : 'lock'} size={18} />
              </span>
              <div className="ws-card__body">
                <h3>{a.title}</h3>
                <p className="ws-card__text">{a.description}</p>
                <p className="ws-card__sub">{date ? `Unlocked ${fmt(date)}` : 'Locked'}</p>
              </div>
            </li>
          );
        })}
      </ul>
    </>
  );
}
