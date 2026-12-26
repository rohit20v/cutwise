import type { Nav } from '../App';
import { IconButton, TopBar } from '../components/Common';

/** Placeholder — implemented by its feature pass (shop, wood library, achievements and rank). */
export function WorkshopScreen({ nav }: { nav: Nav }) {
  return (
    <main className="screen">
      <TopBar left={<IconButton icon="back" label="Back" onClick={nav.home} />} title={<h1>Workshop</h1>} />
    </main>
  );
}
