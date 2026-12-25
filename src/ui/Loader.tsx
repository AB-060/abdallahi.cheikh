import { useEffect, useState } from 'react';
import { useUi } from '../lib/store';
import { profile } from '../content/profile';

/** Full-screen loading curtain: name, thin progress line, percentage. */
export function Loader() {
  const progress = useUi((s) => s.loadProgress);
  const loaded = useUi((s) => s.loaded);
  const [gone, setGone] = useState(false);
  useEffect(() => {
    if (!loaded) return;
    const t = setTimeout(() => setGone(true), 1400);
    return () => clearTimeout(t);
  }, [loaded]);
  if (gone) return null;
  const pct = Math.round(progress);
  return (
    <div className={`loader ${loaded ? 'is-done' : ''}`} role="status" aria-live="polite">
      <div className="loader__name" aria-hidden>
        {profile.name.split('').map((c, i) => (
          <span key={i} style={{ animationDelay: `${i * 40}ms` }}>
            {c === ' ' ? ' ' : c}
          </span>
        ))}
      </div>
      <div className="loader__bar">
        <i style={{ transform: `scaleX(${pct / 100})` }} />
      </div>
      <div className="loader__meta">
        <span>LOADING WORLD</span>
        <span>{String(pct).padStart(3, '0')}%</span>
      </div>
    </div>
  );
}
