import { useUi, setUi } from '../lib/store';
import { sound } from '../lib/audio';
import { scrollToSection } from '../lib/journey';
import { SECTIONS } from '../lib/timeline';

const LABELS: Record<(typeof SECTIONS)[number], string> = {
  identity: 'Identity',
  about: 'About',
  skills: 'Skills',
  projects: 'Projects',
  contact: 'Contact',
};

/** Persistent chrome: monogram, current scene, sound toggle, section rail. */
export function HUD() {
  const loaded = useUi((s) => s.loaded);
  const entered = useUi((s) => s.entered);
  const section = useUi((s) => s.section);
  const on = useUi((s) => s.sound);

  const toggle = async () => {
    await sound.setEnabled(!on);
    setUi({ sound: !on });
  };

  return (
    <>
      <header className={`hud ${loaded ? 'is-visible' : ''}`}>
        <button className="hud__mark" onClick={() => entered && scrollToSection(0)} aria-label="Back to the top">
          A<span>·</span>M<span>·</span>S
        </button>
        <div className="hud__scene mono" aria-live="polite">
          {entered ? `0${section + 2} — ${LABELS[SECTIONS[section]].toUpperCase()}` : '01 — INTRODUCTION'}
        </div>
        <button className={`hud__sound mono ${on ? 'is-on' : ''}`} onClick={toggle} aria-pressed={on}>
          <span className="hud__bars" aria-hidden>
            <i /><i /><i /><i />
          </span>
          SOUND {on ? 'ON' : 'OFF'}
        </button>
      </header>
      <nav className={`rail ${entered ? 'is-visible' : ''}`} aria-label="Sections">
        {SECTIONS.map((s, i) => (
          <button
            key={s}
            className={i === section ? 'is-active' : ''}
            onClick={() => {
              sound.tick();
              scrollToSection(i);
            }}
            aria-label={LABELS[s]}
            aria-current={i === section}
          >
            <span className="rail__label mono">{LABELS[s]}</span>
            <i />
          </button>
        ))}
      </nav>
    </>
  );
}
