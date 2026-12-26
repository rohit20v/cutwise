import type { Nav } from '../App';
import { IconButton, TopBar } from '../components/Common';

/** Placeholder — implemented by its feature pass (design your own levels). */
export function EditorScreen({ nav }: { nav: Nav }) {
  return (
    <main className="screen">
      <TopBar left={<IconButton icon="back" label="Back" onClick={nav.home} />} title={<h1>Create</h1>} />
    </main>
  );
}
