import React from "react";
import { Github, Linkedin } from "lucide-react";
import { projectInfo } from "../config/projectInfo.js";

export default function Developers({ compact = false }) {
  return (
    <section className={compact ? "developers-section compact" : "developers-section"} id="developers">
      <div className="public-section-heading">
        <span className="eyebrow">The team</span>
        <h2>Meet the Developers</h2>
      </div>
      <div className="developer-grid">
        {projectInfo.developers.map((developer) => (
          <article className="developer-card glass-card" key={developer.name}>
            <div className="developer-avatar" aria-hidden="true">
              {developer.initials}
            </div>
            <h3>{developer.name}</h3>
            <p>{developer.role}</p>
            <div className="social-links">
              <a href={developer.github} target="_blank" rel="noreferrer" aria-label={`${developer.name} on GitHub`}><Github size={18} /></a>
              <a href={developer.linkedin} target="_blank" rel="noreferrer" aria-label={`${developer.name} on LinkedIn`}><Linkedin size={18} /></a>
            </div>
          </article>
        ))}
      </div>
      <p className="team-college-line">Developed as a team project at {projectInfo.collegeName}.</p>
    </section>
  );
}
