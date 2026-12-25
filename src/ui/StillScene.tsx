import { useEffect, useRef } from 'react';
import { motion, setUi } from '../lib/store';
import { prefersReducedMotion } from '../lib/device';

/**
 * Backdrop for browsers without WebGL (or when the 3D scene fails): frames rendered from the real
 * 3D scene (tools/capture-stills.mjs), driven by the same `motion` values as the 3D version.
 * The gate, HUD, sections and scroll journey on top are the same components, so the page looks
 * and reads like the 3D experience. In the intro and About frames the avatar regularly lifts the
 * cigarette to his lips (cross-fade to a frame captured mid-gesture).
 */
const ORDER = ['intro', 'rise', 'identity', 'about', 'skills', 'projects', 'contact'] as const;
const SMOKE: Partial<Record<(typeof ORDER)[number], string>> = { intro: 'intro-smoke', about: 'about-smoke' };

const src = (layout: 'desktop' | 'portrait', name: string) => `/stills/${layout}-${name}.jpg`;

/** 0 → 1 → 0 every 13 s: in 0.8 s, hold 2.6 s, out 1.2 s (first drag 3 s after load) */
function smokePulse(t: number) {
  const c = (t + 10) % 13;
  if (c < 0.8) return c / 0.8;
  if (c < 3.4) return 1;
  if (c < 4.6) return 1 - (c - 3.4) / 1.2;
  return 0;
}

export function StillScene() {
  const root = useRef<HTMLDivElement>(null);

  // preload every frame of the layout in use, then report "loaded" so the gate appears
  useEffect(() => {
    const layout = window.matchMedia('(max-aspect-ratio: 85/100)').matches ? 'portrait' : 'desktop';
    const names = [...ORDER, ...Object.values(SMOKE)] as string[];
    let done = 0;
    let cancelled = false;
    Promise.all(
      names.map(
        (n) =>
          new Promise<void>((resolve) => {
            const img = new Image();
            img.onload = img.onerror = () => {
              done++;
              if (!cancelled) setUi({ loadProgress: Math.min(99, (done / names.length) * 100) });
              resolve();
            };
            img.src = src(layout, n);
          }),
      ),
    ).then(() => !cancelled && setUi({ loadProgress: 100, loaded: true }));
    return () => {
      cancelled = true;
    };
  }, []);

  // per-frame cross-fade: the frame below stays opaque, the next one fades in on top of it
  useEffect(() => {
    const reduced = prefersReducedMotion();
    const layers = Array.from(root.current!.querySelectorAll<HTMLElement>('[data-frame]'));
    const byName = new Map(layers.map((l) => [l.dataset.frame!, l]));
    let smooth = 0;
    let px = 0;
    let py = 0;
    let raf = 0;
    const t0 = performance.now();
    let last = t0;
    const tick = (now: number) => {
      const t = (now - t0) / 1000;
      const dt = Math.min(0.25, (now - last) / 1000);
      last = now;
      // position along ORDER: the enter transition covers intro → rise → identity, then scroll
      const target = motion.enter < 1 ? motion.enter * 2 : 2 + motion.progress;
      // time-based easing: the same feel at 30 or 120 frames per second
      smooth += (target - smooth) * (reduced ? 1 : 1 - Math.exp(-dt * 4.5));
      motion.smooth = Math.max(0, smooth - 2);
      const i = Math.min(ORDER.length - 1, Math.floor(smooth));
      const f = smooth - i;
      ORDER.forEach((name, k) => {
        const el = byName.get(name)!;
        el.style.opacity = k === i ? '1' : k === i + 1 ? f.toFixed(3) : '0';
      });
      const pulse = reduced ? 0 : smokePulse(t);
      for (const [base, smokeName] of Object.entries(SMOKE)) {
        const k = ORDER.indexOf(base as (typeof ORDER)[number]);
        const el = byName.get(smokeName!)!;
        el.style.opacity = k === i ? (pulse * (1 - f)).toFixed(3) : '0';
      }
      // slow push-in and a little pointer parallax so the stills feel like a camera
      if (!reduced) {
        const kp = 1 - Math.exp(-dt * 3);
        px += (motion.pointer.x - px) * kp;
        py += (motion.pointer.y - py) * kp;
        const s = 1.06 + 0.015 * Math.sin(t * 0.12);
        root.current!.style.transform = `scale(${s.toFixed(4)}) translate(${(-px * 0.8).toFixed(3)}%, ${(py * 0.6).toFixed(3)}%)`;
      }
      raf = requestAnimationFrame(tick);
    };
    raf = requestAnimationFrame(tick);
    return () => cancelAnimationFrame(raf);
  }, []);

  const frames: string[] = [];
  ORDER.forEach((n) => {
    frames.push(n);
    if (SMOKE[n]) frames.push(SMOKE[n]!);
  });

  return (
    <div className="stills" aria-hidden>
      <div className="stills__inner" ref={root}>
        {frames.map((n, z) => (
          <picture key={n} data-frame={n} style={{ zIndex: z, opacity: n === 'intro' ? 1 : 0 }}>
            <source media="(max-aspect-ratio: 85/100)" srcSet={src('portrait', n)} />
            <img src={src('desktop', n)} alt="" decoding="async" />
          </picture>
        ))}
      </div>
    </div>
  );
}
