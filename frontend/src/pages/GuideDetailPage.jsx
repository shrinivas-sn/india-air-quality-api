import React from 'react';
import { Link, useParams } from 'react-router-dom';
import { GUIDES } from '../content/guidesData';
import { DISPLAY_UPDATED } from '../content/site';
import CodeSnippet from '../components/CodeSnippet';
import JsonViewer from '../components/JsonViewer';
import NotFoundPage from './NotFoundPage';

export default function GuideDetailPage() {
  const { slug } = useParams();
  const guide = GUIDES.find((g) => g.id === slug);
  if (!guide) return <NotFoundPage />;

  return (
    <div className="page-stack">
      <article className="card guide-article">
        <header className="guide-header">
          <p className="mono guide-crumb">
            <Link to="/guides">Guides</Link> · {guide.readTime}
          </p>
          <h1>{guide.title}</h1>
          <p className="hero-lead">{guide.summary}</p>
          <p className="about-updated">{`Last updated: ${DISPLAY_UPDATED}`}</p>
        </header>

        {guide.sections.map((sec) => (
          <section key={sec.heading} className="guide-section">
            <h2>{sec.heading}</h2>
            {sec.paragraphs.map((p) => (
              <p key={p}>{p}</p>
            ))}
            {sec.code ? <CodeSnippet language="bash" code={sec.code} /> : null}
            {sec.responseSnippet ? <JsonViewer data={sec.responseSnippet} /> : null}
          </section>
        ))}
      </article>
    </div>
  );
}
