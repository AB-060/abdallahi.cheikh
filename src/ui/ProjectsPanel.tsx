import { useEffect, useRef } from 'react';
import { ScrollTrigger } from 'gsap/ScrollTrigger';
import { profile } from '../content/profile';
import { displayDescription, liveLabel, useGithubProjects, type GithubProject } from '../lib/github';
import { useReveal } from '../lib/useReveal';
import { sound } from '../lib/audio';

function GithubCard({ p, n, total }: { p: GithubProject; n: number; total: number }) {
  const cfg = profile.github;
  const name = cfg.displayName[p.name] ?? p.name;
  // README technologies first, then GitHub topics that add something (no platform noise)
  const curated = cfg.tech[p.name] ?? [];
  const topics = curated.length
    ? []
    : p.topics.filter((t) => !['android', 'ios', 'mobile-app', 'scripts'].includes(t));
  const tech = [...curated, ...topics];
  return (
    <article className="ghcard rv" data-in data-repo={p.name} style={{ ['--d' as string]: `${(n % 2) * 80}ms` }}>
      <header className="ghcard__head">
        <span className="ghcard__index mono">
          {String(n + 1).padStart(2, '0')}
          <em> / {String(total).padStart(2, '0')}</em>
        </span>
        {p.mainLanguage && (
          <span className="ghcard__lang mono" title={p.language && p.language !== p.mainLanguage ? `GitHub label: ${p.language}` : undefined}>
            <i aria-hidden />
            {p.mainLanguage}
          </span>
        )}
      </header>
      <h3 className="ghcard__name">{name}</h3>
      <p className="ghcard__repo mono">
        {profile.github.user}/{p.name}
      </p>
      <p className="ghcard__desc">{displayDescription(p.description)}</p>
      {tech.length > 0 && (
        <ul className="chips" aria-label="Technologies">
          {tech.map((t) => (
            <li key={t}>{t}</li>
          ))}
        </ul>
      )}
      <div className="ghcard__links">
        <a className="link-arrow" href={p.url} target="_blank" rel="noreferrer" onMouseEnter={() => sound.tick()}>
          <span>GitHub</span>
          <i aria-hidden>↗</i>
        </a>
        {p.homepage && (
          <a className="link-arrow" href={p.homepage} target="_blank" rel="noreferrer" onMouseEnter={() => sound.tick()}>
            <span>{liveLabel(p.homepage)}</span>
            <i aria-hidden>↗</i>
          </a>
        )}
      </div>
    </article>
  );
}

export function ProjectsPanel() {
  const { projects, status, at } = useGithubProjects(true);
  const others = profile.otherProjects;
  const grid = useReveal<HTMLDivElement>();
  const total = projects.length + others.length;

  // the list can change after the live refresh: re-measure the scroll journey
  const count = useRef(projects.length);
  useEffect(() => {
    if (count.current !== projects.length) {
      count.current = projects.length;
      requestAnimationFrame(() => ScrollTrigger.refresh());
    }
  }, [projects.length]);

  const date = new Date(at).toLocaleDateString('en-GB', { day: 'numeric', month: 'short', year: 'numeric' });
  const statusText =
    status === 'checking'
      ? 'Checking GitHub for updates…'
      : status === 'live'
        ? `Live from GitHub · ${projects.length} repositories`
        : status === 'unavailable'
          ? `GitHub is unreachable right now · showing the copy saved on ${date}`
          : `From GitHub · saved on ${date}`;

  return (
    <div className="ghx" data-ui>
      <p className={`ghx__status mono is-${status}`} role="status" aria-live="polite" data-reveal>
        <i aria-hidden />
        {statusText}
        <a href={`https://github.com/${profile.github.user}`} target="_blank" rel="noreferrer">
          github.com/{profile.github.user} ↗
        </a>
      </p>
      <div className="ghx__grid" ref={grid}>
        {projects.map((p, i) => (
          <GithubCard key={p.name} p={p} n={i} total={total} />
        ))}
        {others.map((o, j) => (
          <article key={o.id} className="ghcard ghcard--other rv" data-in>
            <header className="ghcard__head">
              <span className="ghcard__index mono">
                {String(projects.length + j + 1).padStart(2, '0')}
                <em> / {String(total).padStart(2, '0')}</em>
              </span>
              <span className="ghcard__lang mono">{o.kind}</span>
            </header>
            <h3 className="ghcard__name">{o.name}</h3>
            <p className="ghcard__repo mono">{o.note}</p>
            <p className="ghcard__desc">{o.description}</p>
            <ul className="chips" aria-label="Technologies">
              {o.tech.map((t) => (
                <li key={t}>{t}</li>
              ))}
            </ul>
          </article>
        ))}
      </div>
    </div>
  );
}
