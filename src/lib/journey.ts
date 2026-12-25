import gsap from 'gsap';
import { ScrollTrigger } from 'gsap/ScrollTrigger';
import { motion, setUi } from './store';
import { prefersReducedMotion } from './device';
import { smoothstep } from './timeline';

gsap.registerPlugin(ScrollTrigger);

/**
 * Scroll → continuous section position.
 *
 * Every <section data-section> has an anchor scroll position where its camera shot is exactly
 * reached (section centred in the viewport, clamped to the page). Between two anchors the
 * position eases from i to i+1. Because the mapping is a pure function of scrollY, scrolling up
 * reverses every transition exactly. The 3D scene damps this value per frame.
 */
export function initJourney(root: HTMLElement) {
  const sections = Array.from(root.querySelectorAll<HTMLElement>('[data-section]'));
  let anchors: number[] = [];

  const measure = () => {
    const vh = window.innerHeight;
    const maxScroll = document.documentElement.scrollHeight - vh;
    const narrow = window.matchMedia('(max-width: 900px)').matches;
    anchors = sections.map((s) => {
      const top = s.offsetTop;
      const h = s.offsetHeight;
      let a = top + Math.max(0, (h - vh) / 2);
      // Long text sections can opt in to anchoring on their heading instead of their middle:
      // the shot is reached as the heading arrives, so the avatar is framed before the text
      // scrolls over him. data-anchor="lead" (always) or "lead-narrow" (portrait / mobile only).
      const mode = s.dataset.anchor;
      const lead = s.querySelector<HTMLElement>('[data-lead]');
      if (lead && (mode === 'lead' || (mode === 'lead-narrow' && narrow))) {
        const leadTop = lead.getBoundingClientRect().top + window.scrollY;
        a = leadTop - vh * (narrow ? 0.6 : 0.12);
      }
      return Math.min(maxScroll, Math.max(0, a));
    });
    anchors[0] = 0;
    // the last shot is held to the end of the page; it is reached at the bottom unless that
    // section anchors on its heading
    const last = sections[sections.length - 1];
    const lastLead = last.dataset.anchor === 'lead' || (last.dataset.anchor === 'lead-narrow' && narrow);
    if (!lastLead || !last.querySelector('[data-lead]')) anchors[anchors.length - 1] = maxScroll;
  };

  const update = (y: number) => {
    let p = 0;
    if (y >= anchors[anchors.length - 1]) p = anchors.length - 1;
    else
      for (let i = 0; i < anchors.length - 1; i++) {
        if (y < anchors[i + 1]) {
          const span = Math.max(1, anchors[i + 1] - anchors[i]);
          p = i + smoothstep((y - anchors[i]) / span);
          break;
        }
      }
    motion.progress = p;
    setUi({ section: Math.round(p) });
  };

  measure();
  const master = ScrollTrigger.create({
    trigger: root,
    start: 'top top',
    end: 'bottom bottom',
    onUpdate: (self) => update(self.scroll()),
    onRefresh: (self) => {
      measure();
      update(self.scroll());
    },
  });

  // text reveals: play on the way down, reverse on the way up
  const reduced = prefersReducedMotion();
  const reveals = sections.map((s) => {
    const items = s.querySelectorAll<HTMLElement>('[data-reveal]');
    if (!items.length) return null;
    return gsap.fromTo(
      items,
      reduced ? { autoAlpha: 0 } : { autoAlpha: 0, y: 46, clipPath: 'inset(0 0 100% 0)' },
      {
        autoAlpha: 1,
        y: 0,
        clipPath: 'inset(0 0 0% 0)',
        duration: reduced ? 0.3 : 1.05,
        ease: 'power3.out',
        stagger: reduced ? 0 : 0.08,
        scrollTrigger: { trigger: s, start: 'top 72%', end: 'bottom 20%', toggleActions: 'play reverse play reverse' },
      },
    );
  });

  ScrollTrigger.refresh();
  return () => {
    master.kill();
    reveals.forEach((t) => {
      t?.scrollTrigger?.kill();
      t?.kill();
    });
  };
}

/** Smoothly scroll to a section (nav rail). */
export function scrollToSection(index: number) {
  const el = document.querySelectorAll<HTMLElement>('[data-section]')[index];
  if (!el) return;
  const vh = window.innerHeight;
  let y = el.offsetTop + Math.max(0, (el.offsetHeight - vh) / 2);
  const lead = el.querySelector<HTMLElement>('[data-lead]');
  const narrow = window.matchMedia('(max-width: 900px)').matches;
  if (lead && (el.dataset.anchor === 'lead' || (el.dataset.anchor === 'lead-narrow' && narrow)))
    y = lead.getBoundingClientRect().top + window.scrollY - vh * (narrow ? 0.6 : 0.12);
  window.scrollTo({ top: index === 0 ? 0 : y, behavior: prefersReducedMotion() ? 'auto' : 'smooth' });
}
