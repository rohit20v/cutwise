import { useEffect, useState, type ComponentType } from 'react';
import { useHeroWood } from './heroWood';
import '../../styles/hero.css';

/**
 * The Home plank. First paint is this static two-piece plank (identical markup and classes to the live
 * one); the interactive/looping part (HeroPlankLive: cuts, pointer handlers, idle loop, its CSS) is a
 * lazy chunk that takes over once the browser is idle, so none of it weighs on the main bundle.
 */
const idle = (fn: () => void): (() => void) => {
  if (typeof requestIdleCallback === 'function') {
    const id = requestIdleCallback(fn, { timeout: 1500 });
    return () => cancelIdleCallback(id);
  }
  const id = window.setTimeout(fn, 300);
  return () => clearTimeout(id);
};

export function HeroPlank() {
  const wood = useHeroWood();
  const [Live, setLive] = useState<ComponentType | null>(null);
  useEffect(() => {
    let alive = true;
    const cancel = idle(() => {
      import('./HeroPlankLive')
        .then((m) => alive && setLive(() => m.HeroPlankLive))
        .catch(() => {}); // stay static: the plank is decoration
    });
    return () => {
      alive = false;
      cancel();
    };
  }, []);
  if (Live) return <Live />;

  const style = { backgroundColor: 'var(--oak)', ...(wood && { backgroundImage: `url(${wood})` }) };
  return (
    <div className="hp" aria-hidden="true">
      <div className="hp__base" />
      <div className="hp__stage" data-mode="off">
        <div className="hp__piece hp__a" style={style} />
        <div className="hp__piece hp__b" style={style} />
      </div>
    </div>
  );
}
