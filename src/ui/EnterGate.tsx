import { useCallback, useEffect, useState } from 'react';
import gsap from 'gsap';
import { motion, setUi, useUi } from '../lib/store';
import { prefersReducedMotion } from '../lib/device';
import { sound } from '../lib/audio';
import { profile } from '../content/profile';

const intro = profile.intro;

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
      aria-label="Press Enter, or click, to enter the experience"
    >
      {/* landscape: two columns beside the portal; portrait: above and below it */}
      <div className="gate__col gate__col--left">
        <h2 className="gate__welcome">{intro.welcome}</h2>
        <p className="gate__tagline">{intro.tagline}</p>
      </div>
      <div className="gate__col gate__col--right">
        <p className="gate__name">{intro.name}</p>
        <p className="gate__roles">
          {intro.roles.map((r, i) => (
            <span key={r}>
              {i > 0 && <i aria-hidden> · </i>}
              {r}
            </span>
          ))}
        </p>
        <p className="gate__statement">{intro.statement}</p>
      </div>
      <div className="gate__cta">
        <span className="gate__line" />
        <span className="gate__label">{intro.cta}</span>
        <span className="gate__line" />
      </div>
    </div>
  );
}
