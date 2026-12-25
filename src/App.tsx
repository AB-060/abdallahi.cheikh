import { Component, lazy, Suspense, useEffect, useMemo, useRef, type ReactNode } from 'react';
import { motion, setUi, useUi } from './lib/store';
import { hasWebGL } from './lib/device';
import { initJourney } from './lib/journey';
import { Loader } from './ui/Loader';
import { EnterGate } from './ui/EnterGate';
import { HUD } from './ui/HUD';
import { Sections } from './ui/Sections';
import { StillScene } from './ui/StillScene';

// three.js + the scene are split out of the first bundle and loaded lazily
const Experience = lazy(() => import('./experience/Experience'));

class SceneBoundary extends Component<{ children: ReactNode }, { failed: boolean }> {
  state = { failed: false };
  static getDerivedStateFromError() {
    return { failed: true };
  }
  componentDidCatch(err: unknown) {
    console.error('[scene]', err);
    setUi({ error: 'The 3D scene could not start on this device.' });
  }
  render() {
    return this.state.failed ? null : this.props.children;
  }
}

export default function App() {
  const webgl = useMemo(hasWebGL, []);
  const error = useUi((s) => s.error);
  const entered = useUi((s) => s.entered);
  const journeyRef = useRef<HTMLDivElement>(null);

  // pointer for parallax / head follow
  useEffect(() => {
    const onMove = (e: PointerEvent) => {
      if (e.pointerType !== 'mouse') return;
      motion.pointer.x = (e.clientX / window.innerWidth) * 2 - 1;
      motion.pointer.y = -((e.clientY / window.innerHeight) * 2 - 1);
    };
    window.addEventListener('pointermove', onMove, { passive: true });
    return () => window.removeEventListener('pointermove', onMove);
  }, []);

  // scroll journey starts once the visitor has entered
  useEffect(() => {
    if (!entered || !journeyRef.current) return;
    return initJourney(journeyRef.current.querySelector('#journey') as HTMLElement);
  }, [entered]);

  // without WebGL (or if the 3D scene fails) the same page runs over frames rendered from the scene
  const still = !webgl || !!error;
  useEffect(() => {
    if (still) console.info('[portfolio] WebGL unavailable: showing the pre-rendered version.', error ?? '');
  }, [still, error]);

  return (
    <>
      {still ? (
        <StillScene />
      ) : (
        <SceneBoundary>
          <Suspense fallback={null}>
            <Experience />
          </Suspense>
        </SceneBoundary>
      )}
      <div className="vignette" aria-hidden />
      <div className="grain" aria-hidden />
      <HUD />
      <div ref={journeyRef} className={`journey-wrap ${entered ? 'is-entered' : ''}`}>
        <Sections />
      </div>
      <EnterGate />
      <Loader />
    </>
  );
}
