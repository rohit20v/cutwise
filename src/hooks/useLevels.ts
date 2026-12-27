import { useEffect, useState } from 'react';
import { loadedLevels, loadLevels, type LevelData } from '../game/levels/loadLevels';

/** The full level data, or null until its chunk has loaded (render a skeleton meanwhile). */
export function useLevels(): LevelData | null {
  const [data, setData] = useState(loadedLevels);
  useEffect(() => {
    if (data) return;
    let live = true;
    loadLevels().then((m) => live && setData(m), () => {});
    return () => {
      live = false;
    };
  }, [data]);
  return data;
}
