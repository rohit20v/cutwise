import { useProgress } from '../../hooks/useStores';
import type { Nav } from '../App';
import { IconButton, TopBar } from '../components/Common';
import { Icon } from '../components/Icon';
import { HappyCard, StashCard, WheelCard } from '../components/boosters/BonusCards';
import '../../styles/boosters.css';

/** Bonus: the wheel, Happy Hour and the booster stash. Every ad here is opt-in; each action also works with wood chips. */
export function BonusScreen({ nav }: { nav: Nav }) {
  const { meta } = useProgress();
  return (
    <main className="screen bonus">
      <TopBar
        left={<IconButton icon="back" label="Home" onClick={nav.home} />}
        title={<h1>Bonus</h1>}
        right={
          <span className="bonus__chips tabular" role="img" aria-label={`${meta.chips} wood chips`}>
            <Icon name="chips" size={16} /> {meta.chips}
          </span>
        }
      />
      <div className="bonus__scroll">
        <WheelCard />
        <HappyCard />
        <StashCard />
      </div>
    </main>
  );
}
