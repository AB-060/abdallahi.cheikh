import { profile } from '../content/profile';
import { sound } from '../lib/audio';
import { SkillsPanel } from './SkillsPanel';
import { ProjectsPanel } from './ProjectsPanel';
import { ContactForm } from './ContactForm';

/**
 * The DOM half of the journey. Each <section data-section> is a scroll segment whose camera shot
 * lives in experience/keyframes.ts (same order). Text sits in the space each shot leaves free.
 */
export function Sections({ staticMode = false }: { staticMode?: boolean }) {
  const p = profile;
  return (
    <main className={`journey ${staticMode ? 'is-static' : ''}`} id="journey">
      {/* 02 — IDENTITY : the 3D monument carries the name */}
      <section className="sec sec--identity" data-section="identity" aria-labelledby="h-identity">
        <h1 id="h-identity" className="visually-hidden">{p.name}</h1>
        {staticMode && <h1 className="static-name">{p.name}</h1>}
        <div className="identity">
          <div className="identity__who">
            <p className="eyebrow mono" data-reveal>02 — IDENTITY</p>
            <h2 className="identity__question" data-reveal>{p.identity.question}</h2>
            {p.identity.paragraphs.map((t) => (
              <p className="identity__text" key={t} data-reveal>
                {t}
              </p>
            ))}
          </div>
          <div className="identity__pillars">
            <h3 className="label mono" data-reveal>{p.identity.heading}</h3>
            <ul>
              {p.identity.pillars.map((pl, i) => (
                <li key={pl.title} data-reveal>
                  <span className="identity__num mono">0{i + 1}</span>
                  <strong>{pl.title}</strong>
                  <span className="identity__pillarText">{pl.text}</span>
                </li>
              ))}
            </ul>
          </div>
          <div className="identity__motto" data-reveal>
            <p className="identity__mottoText">
              {/* one sentence per line, text unchanged */}
              {p.identity.motto.split(/(?<=\.)\s+/).map((line) => (
                <span key={line}>{line} </span>
              ))}
            </p>
            <p className="identity__location mono">{p.identity.location}</p>
          </div>
          <div className="identity__scroll mono" data-reveal>
            <span>SCROLL</span>
            <i />
          </div>
        </div>
      </section>

      {/* 03 — ABOUT */}
      <section className="sec sec--about" data-section="about" data-anchor="lead-narrow" aria-labelledby="h-about">
        <div className="panel panel--left">
          <p className="eyebrow mono" data-reveal data-lead>03 — ABOUT</p>
          <h2 id="h-about" className="display" data-reveal>
            About <span className="outline">me</span>
          </h2>
          <p className="lead" data-reveal>{p.about.paragraphs[0]}</p>
          {p.about.paragraphs.slice(1).map((t) => (
            <p className="about__text" key={t} data-reveal>
              {t}
            </p>
          ))}
          <div className="about__approach" data-reveal>
            <h3 className="label mono">{p.about.approachHeading}</h3>
            <ol>
              {p.about.approach.map((t, i) => (
                <li key={t}>
                  <span className="mono">0{i + 1}</span>
                  {t}
                </li>
              ))}
            </ol>
          </div>
          {p.about.education.length > 0 && (
            <div data-reveal>
              <h3 className="label mono">Education</h3>
              <ul className="lines">
                {p.about.education.map((e) => (
                  <li key={e.title}>
                    <strong>{e.title}</strong> — {e.place}
                    {e.period ? ` · ${e.period}` : ''}
                  </li>
                ))}
              </ul>
            </div>
          )}
          <div className="about__fields" data-reveal>
            <h3 className="label mono">{p.about.fieldsHeading}</h3>
            <ul className="tags">
              {p.about.fields.map((t) => (
                <li key={t}>{t}</li>
              ))}
            </ul>
          </div>
        </div>
      </section>

      {/* 04 — SKILLS */}
      <section className="sec sec--skills" data-section="skills" data-anchor="lead" aria-labelledby="h-skills">
        <div className="panel panel--right panel--skills">
          <p className="eyebrow mono" data-reveal data-lead>04 — SKILLS</p>
          <h2 id="h-skills" className="display" data-reveal>
            Technical <span className="outline">skills</span>
          </h2>
          <SkillsPanel />
        </div>
      </section>

      {/* 05 — PROJECTS */}
      <section className="sec sec--projects" data-section="projects" aria-labelledby="h-projects">
        <div className="panel panel--left panel--wide">
          <p className="eyebrow mono" data-reveal>05 — PROJECTS</p>
          <h2 id="h-projects" className="display display--xl" data-reveal>
            GitHub <span className="outline">projects</span>
          </h2>
          <ProjectsPanel />
        </div>
      </section>

      {/* 06 — CONTACT */}
      <section className="sec sec--contact" data-section="contact" data-anchor="lead-narrow" aria-labelledby="h-contact">
        <div className="contact">
          <p className="eyebrow mono" data-reveal data-lead>06 — CONTACT</p>
          <h2 id="h-contact" className="contact__title" data-reveal>
            <span>Let’s build</span>
            <span className="outline">something</span>
            <span>secure.</span>
          </h2>
          <div className="contact__body">
            <div data-reveal>
              <ContactForm />
            </div>
            <ul className="contact__links" data-reveal>
              {p.contact.links.map((l) => (
                <li key={l.href}>
                  <a href={l.href} target="_blank" rel="noreferrer" onMouseEnter={() => sound.tick()}>
                    <span className="mono">{l.label.toUpperCase()}</span>
                    <strong>{l.href.replace(/^https?:\/\//, '')}</strong>
                    <i aria-hidden>↗</i>
                  </a>
                </li>
              ))}
            </ul>
          </div>
          <footer className="footer mono" data-reveal>
            <span>© {new Date().getFullYear()} {p.name}</span>
            <span>Three.js · React Three Fiber · GSAP · Blender</span>
          </footer>
        </div>
      </section>
    </main>
  );
}
