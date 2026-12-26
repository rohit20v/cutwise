import { rankForXp } from '../../game/meta/rank';
import { useProgress } from '../../hooks/useStores';
import '../../styles/meta-badge.css';
import { Icon } from './Icon';

/** Chips / rank / streak summary on the home screen; opens the workshop. */
export function MetaBadge({ onOpen }: { onOpen: () => void }) {
  const { meta } = useProgress();
  const rank = rankForXp(meta.xp);
  return (
    <button
      type="button"
      className="meta-badge"
      onClick={onOpen}
      aria-label={`Workshop: ${meta.chips} wood chips, rank ${rank}${meta.streak >= 2 ? `, streak ${meta.streak}` : ''}`}
    >
      <span className="meta-badge__item">
        <Icon name="chips" size={16} />
        <b className="tabular">{meta.chips}</b>
      </span>
      <span className="meta-badge__item" aria-hidden="true">
        Rank {rank}
      </span>
      {meta.streak >= 2 && (
        <span className="meta-badge__item meta-badge__streak" aria-hidden="true">
          <Icon name="flame" size={16} filled />
          <b className="tabular">{meta.streak}</b>
        </span>
      )}
    </button>
  );
}
