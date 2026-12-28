import { useEffect, useState } from 'react';

/** The oak texture as a data URL; generated once per session (it is a lazy chunk and ~10 ms of canvas work). */
let url = '';
let pending: Promise<string> | null = null;
const listeners = new Set<(u: string) => void>();

function load(): Promise<string> {
  pending ??= import('../../game/rendering/woodTextures')
    .then((m) => {
      url = m.generateWoodCanvas('oak', 512, 48).toDataURL('image/jpeg', 0.85);
      listeners.forEach((f) => f(url));
      return url;
    })
    .catch(() => {
      pending = null; // retry on the next mount
      return '';
    });
  return pending;
}

/** '' until the texture is ready (the plain oak colour shows meanwhile); instant on later mounts. */
export function useHeroWood(): string {
  const [wood, setWood] = useState(url);
  useEffect(() => {
    if (url) return;
    listeners.add(setWood);
    void load();
    return () => void listeners.delete(setWood);
  }, []);
  return wood;
}
