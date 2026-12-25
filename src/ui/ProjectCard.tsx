import type { Project } from '../content/profile';
import { sound } from '../lib/audio';

/** Reusable project block. Only renders the fields a project actually has. */
export function ProjectCard({ project, index, total }: { project: Project; index: number; total: number }) {
  const n = String(index + 1).padStart(2, '0');
  return (
    <article className="project" data-reveal>
      <div className="project__index mono">
        <span>{n}</span>
        <span className="project__of">/ {String(total).padStart(2, '0')}</span>
      </div>
      <h3 className="project__name">{project.name}</h3>
      <p className="project__kind mono">{project.kind}</p>
      <p className="project__desc">{project.description}</p>
      {project.highlights.length > 0 && (
        <ul className="project__highlights">
          {project.highlights.map((h) => (
            <li key={h}>{h}</li>
          ))}
        </ul>
      )}
      <ul className="chips" aria-label="Technologies">
        {project.tech.map((t) => (
          <li key={t}>{t}</li>
        ))}
      </ul>
      {project.screenshots.length > 0 && (
        <div className="project__shots">
          {project.screenshots.map((src, i) => (
            <img key={src} src={src} alt={`${project.name}, image ${i + 1}`} loading="lazy" decoding="async" />
          ))}
        </div>
      )}
      <div className="project__links">
        {project.github && (
          <a className="link-arrow" href={project.github} target="_blank" rel="noreferrer" onMouseEnter={() => sound.tick()}>
            <span>Source on GitHub</span>
            <i aria-hidden>↗</i>
          </a>
        )}
        {project.live && (
          <a className="link-arrow" href={project.live} target="_blank" rel="noreferrer" onMouseEnter={() => sound.tick()}>
            <span>Live demo</span>
            <i aria-hidden>↗</i>
          </a>
        )}
        {project.note && <span className="project__note mono">{project.note}</span>}
      </div>
    </article>
  );
}
