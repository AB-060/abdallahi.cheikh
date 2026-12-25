import { useSyncExternalStore } from 'react';

/**
 * Shared experience state.
 * - `motion` holds per-frame values written by GSAP / input and read inside useFrame
 *   (plain mutable object: no React re-render per frame).
 * - `ui` holds coarse state for the DOM (loaded, entered, section…) with a tiny subscribe API.
 */
export const motion = {
  /** 0 → 1 : intro "enter" transition */
  enter: 0,
  /** continuous section position 0 … SECTIONS-1, written by ScrollTrigger */
  progress: 0,
  /** damped copy of progress (what the 3D scene actually uses) */
  smooth: 0,
  /** normalised pointer -1 … 1 */
  pointer: { x: 0, y: 0 },
  /** skill word hovered in the DOM list (index or -1) */
  hoverSkill: -1,
  /** avatar yaw requested by the current shot (rad) */
  avatarYaw: 0,
  /** distance from the camera to what it is looking at (written by the camera rig) */
  camDist: 5,
};

export type UiState = {
  loaded: boolean;
  loadProgress: number;
  entered: boolean;
  section: number;
  sound: boolean;
  error: string | null;
};

let ui: UiState = { loaded: false, loadProgress: 0, entered: false, section: 0, sound: false, error: null };
const listeners = new Set<() => void>();

export function setUi(patch: Partial<UiState>) {
  let changed = false;
  for (const k in patch) {
    const key = k as keyof UiState;
    if (ui[key] !== patch[key]) changed = true;
  }
  if (!changed) return;
  ui = { ...ui, ...patch };
  listeners.forEach((l) => l());
}

export function getUi() {
  return ui;
}

export function useUi<T>(select: (s: UiState) => T): T {
  return useSyncExternalStore(
    (l) => {
      listeners.add(l);
      return () => listeners.delete(l);
    },
    () => select(ui),
  );
}
