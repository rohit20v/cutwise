import { useCallback, useRef, useState, type KeyboardEvent } from 'react';
import { useProgress } from '../../hooks/useStores';
import '../../styles/workshop.css';
import type { Nav } from '../App';
import { AchievementsTab } from '../components/workshop/AchievementsTab';
import { MyWorkshop } from '../components/workshop/MyWorkshop';
import { LibraryTab } from '../components/workshop/LibraryTab';
import { RankTab } from '../components/workshop/RankTab';
import { ShopTab } from '../components/workshop/ShopTab';
import { IconButton, TopBar } from '../components/Common';
import { LiveRegion } from '../components/LiveRegion';
import { Icon } from '../components/Icon';

const TABS = [
  { id: 'shop', label: 'Shop' },
  { id: 'library', label: 'Library' },
  { id: 'achievements', label: 'Achievements' },
  { id: 'rank', label: 'Rank' },
  { id: 'mine', label: 'My Workshop' },
] as const;
type TabId = (typeof TABS)[number]['id'];

export function WorkshopScreen({ nav }: { nav: Nav }) {
  const { meta } = useProgress();
  const [tab, setTab] = useState<TabId>('shop');
  const [message, setMessage] = useState<{ id: number; text: string } | null>(null);
  const refs = useRef<(HTMLButtonElement | null)[]>([]);
  const announce = useCallback((text: string) => setMessage((m) => ({ id: (m?.id ?? 0) + 1, text })), []);

  const onKeyDown = (e: KeyboardEvent, i: number) => {
    const to = e.key === 'ArrowRight' ? i + 1 : e.key === 'ArrowLeft' ? i - 1 : e.key === 'Home' ? 0 : e.key === 'End' ? TABS.length - 1 : null;
    if (to === null) return;
    e.preventDefault();
    const n = (to + TABS.length) % TABS.length;
    setTab(TABS[n].id);
    refs.current[n]?.focus();
  };

  return (
    <main className="screen ws">
      <TopBar
        left={<IconButton icon="back" label="Back" onClick={nav.home} />}
        title={<h1>Workshop</h1>}
        right={
          <span className="ws-chips" role="img" aria-label={`${meta.chips} wood chips`}>
            <Icon name="chips" size={16} />
            <b className="tabular">{meta.chips}</b>
          </span>
        }
      />
      <div className="ws-tabs" role="tablist" aria-label="Workshop sections">
        {TABS.map((t, i) => (
          <button
            key={t.id}
            ref={(el) => {
              refs.current[i] = el;
            }}
            type="button"
            role="tab"
            id={`ws-tab-${t.id}`}
            aria-selected={tab === t.id}
            aria-controls={tab === t.id ? 'ws-panel' : undefined}
            tabIndex={tab === t.id ? 0 : -1}
            onClick={() => setTab(t.id)}
            onKeyDown={(e) => onKeyDown(e, i)}
          >
            {t.label}
          </button>
        ))}
      </div>
      <div key={tab} className="ws-scroll pane-in" role="tabpanel" id="ws-panel" aria-labelledby={`ws-tab-${tab}`} tabIndex={0}>
        {tab === 'shop' && <ShopTab meta={meta} announce={announce} />}
        {tab === 'library' && <LibraryTab meta={meta} />}
        {tab === 'achievements' && <AchievementsTab meta={meta} />}
        {tab === 'rank' && <RankTab meta={meta} />}
        {tab === 'mine' && <MyWorkshop meta={meta} />}
      </div>
      <LiveRegion message={message} />
    </main>
  );
}
