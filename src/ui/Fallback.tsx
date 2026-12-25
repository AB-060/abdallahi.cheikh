import { Sections } from './Sections';

/** Shown when WebGL is unavailable or the 3D scene failed: same content, static hero image. */
export function Fallback({ reason }: { reason: string }) {
  return (
    <div className="fallback">
      <div className="fallback__hero">
        <img src="/images/avatar-hero-bw.webp" alt="3D portrait of Abdallahi Med Sidina in a black suit, smoking" />
        <p className="mono fallback__note">{reason}</p>
      </div>
      <Sections staticMode />
    </div>
  );
}
