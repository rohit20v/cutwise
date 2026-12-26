import type { Nav } from '../App';
import { IconButton, TopBar } from '../components/Common';

/** Placeholder — implemented by its feature pass (commissions, time attack and rush). */
export function ModesScreen({ nav }: { nav: Nav }) {
  return (
    <main className="screen">
      <TopBar left={<IconButton icon="back" label="Back" onClick={nav.home} />} title={<h1>Commissions</h1>} />
    </main>
  );
}
