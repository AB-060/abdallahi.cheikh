import { profile } from '../content/profile';
import { motion } from '../lib/store';
import { sound } from '../lib/audio';
import { ProjectCard } from './ProjectCard';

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
      <section className="sec sec--about" data-section="about" aria-labelledby="h-about">
        <div className="panel panel--left">
          <p className="eyebrow mono" data-reveal>03 — ABOUT</p>
          <h2 id="h-about" className="display" data-reveal>
            Where <span className="outline">security</span>
            <br /> meets software.
          </h2>
          <p className="lead" data-reveal>{p.about.intro}</p>
          <div className="about__grid">
            <div data-reveal>
              <h3 className="label mono">Background</h3>
              <ul className="lines">
                {p.about.background.map((b) => (
                  <li key={b}>{b}</li>
                ))}
              </ul>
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
            <div data-reveal>
              <h3 className="label mono">Interests</h3>
              <ul className="tags">
                {p.about.interests.map((t) => (
                  <li key={t}>{t}</li>
                ))}
              </ul>
            </div>
          </div>
        </div>
      </section>

      {/* 04 — SKILLS */}
      <section className="sec sec--skills" data-section="skills" aria-labelledby="h-skills">
        <div className="panel panel--right">
          <p className="eyebrow mono" data-reveal>04 — SKILLS</p>
          <h2 id="h-skills" className="display" data-reveal>
            Tools of the <span className="outline">trade</span>
          </h2>
          <div className="skills">
            {p.skills.map((g) => (
              <div className="skills__group" key={g.group} data-reveal>
                <h3 className="label mono">{g.group}</h3>
                <ul>
                  {g.items.map((item) => {
                    const ring = p.skillRing.findIndex((w) => w.replace(/ /g, '') === item.toUpperCase().replace(/ /g, '').replace('TECHNOLOGIES', ''));
                    return (
                      <li
                        key={item}
                        onMouseEnter={() => {
                          motion.hoverSkill = ring;
                          sound.tick();
                        }}
                        onMouseLeave={() => (motion.hoverSkill = -1)}
                      >
                        {item}
                      </li>
                    );
                  })}
                </ul>
              </div>
            ))}
          </div>
          <p className="toolbelt mono" data-reveal>
            ALSO IN USE — {p.toolbelt.join(' · ')}
          </p>
        </div>
      </section>

      {/* 05 — PROJECTS */}
      <section className="sec sec--projects" data-section="projects" aria-labelledby="h-projects">
        <div className="panel panel--left panel--wide">
          <p className="eyebrow mono" data-reveal>05 — PROJECTS</p>
          <h2 id="h-projects" className="display display--xl" data-reveal>
            Selected <span className="outline">work</span>
          </h2>
          <div className="projects">
            {p.projects.map((proj, i) => (
              <ProjectCard key={proj.id} project={proj} index={i} total={p.projects.length} />
            ))}
          </div>
        </div>
      </section>

      {/* 06 — CONTACT */}
      <section className="sec sec--contact" data-section="contact" aria-labelledby="h-contact">
        <div className="contact">
          <p className="eyebrow mono" data-reveal>06 — CONTACT</p>
          <h2 id="h-contact" className="contact__title" data-reveal>
            <span>Let’s build</span>
            <span className="outline">something</span>
            <span>secure.</span>
          </h2>
          <ul className="contact__links" data-reveal>
            {p.contact.email && (
              <li>
                <a href={`mailto:${p.contact.email}`} onMouseEnter={() => sound.tick()}>
                  <span className="mono">E-MAIL</span>
                  <strong>{p.contact.email}</strong>
                </a>
              </li>
            )}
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
          <footer className="footer mono" data-reveal>
            <span>© {new Date().getFullYear()} {p.name}</span>
            <span>Three.js · React Three Fiber · GSAP · Blender</span>
          </footer>
        </div>
      </section>
    </main>
  );
}
