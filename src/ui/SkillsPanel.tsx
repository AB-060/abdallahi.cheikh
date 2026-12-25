import { useMemo, useState } from 'react';
import { profile, type SkillCategory, type SkillLevel } from '../content/profile';
import { motion } from '../lib/store';
import { sound } from '../lib/audio';
import { useReveal } from '../lib/useReveal';

const LEVELS: { id: SkillLevel; label: string; hint: string }[] = [
  { id: 'used', label: 'Used in projects', hint: 'used in my projects' },
  { id: 'exploring', label: 'Currently exploring', hint: 'started, not yet in a finished project' },
  { id: 'familiar', label: 'Familiar with', hint: 'studied, not yet used in a project' },
];

type Filter = 'all' | SkillLevel;

/** 24px monochrome line icons, one per category */
function Icon({ name }: { name: SkillCategory['icon'] }) {
  const p = { fill: 'none', stroke: 'currentColor', strokeWidth: 1.4, strokeLinecap: 'round' as const, strokeLinejoin: 'round' as const };
  const d: Record<SkillCategory['icon'], React.ReactNode> = {
    code: <path {...p} d="M8 7l-5 5 5 5M16 7l5 5-5 5M13.5 4l-3 16" />,
    layout: (
      <g {...p}>
        <rect x="3" y="4" width="18" height="16" rx="1.5" />
        <path d="M3 9h18M9 9v11" />
      </g>
    ),
    server: (
      <g {...p}>
        <rect x="3.5" y="4" width="17" height="7" rx="1.2" />
        <rect x="3.5" y="13" width="17" height="7" rx="1.2" />
        <path d="M7 7.5h.01M7 16.5h.01M11 7.5h6M11 16.5h6" />
      </g>
    ),
    phone: (
      <g {...p}>
        <rect x="6.5" y="2.5" width="11" height="19" rx="2" />
        <path d="M10.5 18.5h3" />
      </g>
    ),
    chip: (
      <g {...p}>
        <rect x="6" y="6" width="12" height="12" rx="1.2" />
        <rect x="9.5" y="9.5" width="5" height="5" />
        <path d="M9 2.5V6M15 2.5V6M9 18v3.5M15 18v3.5M2.5 9H6M2.5 15H6M18 9h3.5M18 15h3.5" />
      </g>
    ),
    database: (
      <g {...p}>
        <ellipse cx="12" cy="5.5" rx="7.5" ry="2.8" />
        <path d="M4.5 5.5v13c0 1.5 3.4 2.8 7.5 2.8s7.5-1.3 7.5-2.8v-13M4.5 12c0 1.5 3.4 2.8 7.5 2.8s7.5-1.3 7.5-2.8" />
      </g>
    ),
    shield: (
      <g {...p}>
        <path d="M12 2.8l7.5 3v5.6c0 4.6-3.1 8.4-7.5 9.8-4.4-1.4-7.5-5.2-7.5-9.8V5.8z" />
        <path d="M8.8 12l2.2 2.2 4.2-4.4" />
      </g>
    ),
    network: (
      <g {...p}>
        <circle cx="12" cy="5" r="2.2" />
        <circle cx="5" cy="19" r="2.2" />
        <circle cx="19" cy="19" r="2.2" />
        <path d="M12 7.2v4.3M12 11.5l-5.6 5.8M12 11.5l5.6 5.8M7.2 19h9.6" />
      </g>
    ),
    terminal: (
      <g {...p}>
        <rect x="3" y="4" width="18" height="16" rx="1.5" />
        <path d="M7 9.5l3 2.5-3 2.5M12.5 15H17" />
      </g>
    ),
  };
  return (
    <svg className="skillcat__icon" viewBox="0 0 24 24" width="22" height="22" aria-hidden>
      {d[name]}
    </svg>
  );
}

export function SkillsPanel() {
  const cats = profile.skillCategories;
  const [filter, setFilter] = useState<Filter>('all');
  const list = useReveal<HTMLDivElement>();

  // counts of distinct skills per level (a skill listed in two categories counts once)
  const counts = useMemo(() => {
    const seen = new Map<string, SkillLevel>();
    cats.forEach((c) => c.items.forEach((s) => seen.set(s.name, s.level)));
    const c = { all: seen.size, used: 0, exploring: 0, familiar: 0 } as Record<Filter, number>;
    seen.forEach((l) => c[l]++);
    return c;
  }, [cats]);

  return (
    <div className="skillsx" data-ui>
      <div className="skillsx__bar" data-reveal>
        <div className="skillsx__filters" role="group" aria-label="Filter skills by level">
          {(['all', ...LEVELS.map((l) => l.id)] as Filter[]).filter((f) => counts[f] > 0).map((f) => (
            <button
              key={f}
              type="button"
              className={`skillsx__filter lvl-${f}`}
              aria-pressed={filter === f}
              onClick={() => {
                setFilter(f);
                sound.tick();
              }}
            >
              <i aria-hidden />
              {f === 'all' ? 'All' : LEVELS.find((l) => l.id === f)!.label}
              <span className="mono">{counts[f]}</span>
            </button>
          ))}
        </div>
        <p className="skillsx__method mono">
          Hover a skill to see the public repository where it appears, when there is one.
        </p>
      </div>

      <div className={`skillsx__grid filter-${filter}`} ref={list}>
        {cats.map((c, ci) => {
          const shown = filter === 'all' ? c.items.length : c.items.filter((s) => s.level === filter).length;
          return (
            <section
              key={c.id}
              className={`skillcat rv ${shown === 0 ? 'is-empty' : ''}`}
              data-in
              style={{ ['--d' as string]: `${(ci % 2) * 70}ms` }}
              aria-labelledby={`sk-${c.id}`}
              onMouseEnter={() => (motion.hoverSkill = ci)}
              onMouseLeave={() => (motion.hoverSkill = -1)}
            >
              <header className="skillcat__head">
                <Icon name={c.icon} />
                <span className="skillcat__letter mono">{c.letter}</span>
                <h3 id={`sk-${c.id}`} className="skillcat__title">
                  {c.title}
                </h3>
                <span className="skillcat__count mono">{String(c.items.length).padStart(2, '0')}</span>
              </header>
              <ul className="skillcat__items">
                {c.items.map((s) => (
                  <li
                    key={s.name}
                    className={`skill lvl-${s.level} ${filter !== 'all' && filter !== s.level ? 'is-dim' : ''}`}
                    data-evidence={s.evidence?.join(' · ')}
                  >
                    <i aria-hidden />
                    {s.name}
                    <span className="visually-hidden">
                      {' '}
                      — {LEVELS.find((l) => l.id === s.level)!.label}
                      {s.evidence ? `: ${s.evidence.join(', ')}` : ''}
                    </span>
                  </li>
                ))}
              </ul>
            </section>
          );
        })}
      </div>

      <ul className="skillsx__legend mono" aria-label="Levels">
        {LEVELS.filter((l) => counts[l.id] > 0).map((l) => (
          <li key={l.id} className={`lvl-${l.id}`}>
            <i aria-hidden />
            <strong>{l.label}</strong> — {l.hint}
          </li>
        ))}
      </ul>
    </div>
  );
}
