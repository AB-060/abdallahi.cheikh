import { useEffect, useRef } from 'react';

/**
 * Reversible reveal for lists that can change after load (GitHub cards, skill cards): every
 * `[data-in]` element inside the returned container gets `.is-in` while it is on screen.
 * Elements added later are picked up too. The animation itself is CSS (see .rv in global.css).
 */
export function useReveal<T extends HTMLElement>() {
  const ref = useRef<T>(null);
  useEffect(() => {
    const root = ref.current;
    if (!root) return;
    const io = new IntersectionObserver(
      (entries) => entries.forEach((e) => e.target.classList.toggle('is-in', e.isIntersecting)),
      { rootMargin: '0px 0px -8% 0px', threshold: 0.08 },
    );
    const watch = () => root.querySelectorAll('[data-in]').forEach((el) => io.observe(el));
    watch();
    const mo = new MutationObserver(watch);
    mo.observe(root, { childList: true, subtree: true });
    return () => {
      io.disconnect();
      mo.disconnect();
    };
  }, []);
  return ref;
}
