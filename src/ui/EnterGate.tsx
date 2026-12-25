import { useCallback, useEffect, useState } from 'react';
import gsap from 'gsap';
import { motion, setUi, useUi } from '../lib/store';
import { prefersReducedMotion } from '../lib/device';
import { sound } from '../lib/audio';
import { profile } from '../content/profile';

/**
 * Scene 01 overlay. Shown once the world is loaded; a click / tap / Enter starts the
 * cinematic transition (camera sweep + monument rising) and then unlocks scrolling.
 */
export function EnterGate() {
  const loaded = useUi((s) => s.loaded);
  const entered = useUi((s) => s.entered);
  const [leaving, setLeaving] = useState(false);

  const enter = useCallback(() => {
    if (!loaded || leaving || entered) return;
    setLeaving(true);
    sound.whoosh(3.2);
    const reduced = prefersReducedMotion();
    gsap.to(motion, {
      enter: 1,
      duration: reduced ? 1.2 : 4.2,
      ease: 'none', // easing lives in the scene (camera, letters) so each part has its own curve
      onComplete: () => {
        document.documentElement.classList.remove('is-locked');
        setUi({ entered: true });
      },
    });
  }, [loaded, leaving, entered]);

  useEffect(() => {
    const onKey = (e: KeyboardEvent) => {
      if (e.key === 'Enter' || e.key === ' ') {
        e.preventDefault();
        enter();
      }
    };
    window.addEventListener('keydown', onKey);
    return () => window.removeEventListener('keydown', onKey);
  }, [enter]);

  if (entered) return null;
  return (
    <div
      className={`gate ${loaded ? 'is-ready' : ''} ${leaving ? 'is-leaving' : ''}`}
      onClick={enter}
      role="button"
      tabIndex={0}
      aria-label="Click to enter the experience"
    >
      <div className="gate__top">
        <span className="mono">PORTFOLIO — {new Date().getFullYear()}</span>
        <span className="mono">{profile.domains.join(' / ').toUpperCase()}</span>
      </div>
      <div className="gate__cta">
        <span className="gate__line" />
        <span className="gate__label">CLICK TO ENTER</span>
        <span className="gate__line" />
      </div>
      <div className="gate__bottom mono">
        <span>{profile.name}</span>
        <span>SCENE 01 · INTRODUCTION</span>
      </div>
    </div>
  );
}
