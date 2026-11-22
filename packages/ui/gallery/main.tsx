import { createElement, type ComponentType } from 'react';
import { createRoot } from 'react-dom/client';
import { I18nProvider } from 'react-aria-components';
import '../src/styles.css';

type StoryModule = { default?: { title: string }; [story: string]: unknown };
const modules = import.meta.glob<StoryModule>('../src/components/**/*.stories.tsx', { eager: true });

const params = new URLSearchParams(location.search);
const theme = params.get('theme') ?? 'dark';
const only = params.get('story');
document.documentElement.dataset['theme'] = theme;
document.documentElement.dataset['reducedMotion'] = 'true';

interface Story {
  id: string;
  title: string;
  name: string;
  render: ComponentType;
}
const stories: Story[] = Object.values(modules)
  .flatMap((m) => {
    const title = m.default?.title ?? 'Tanpa judul';
    return Object.entries(m)
      .filter(([key, value]) => key !== 'default' && typeof value === 'function')
      .map(([name, render]) => ({ id: `${title}/${name}`, title, name, render: render as ComponentType }));
  })
  .filter((s) => !only || s.title === only);

const titles = [...new Set(stories.map((s) => s.title))];
(window as unknown as { __galleryTitles: string[] }).__galleryTitles = titles;

function Gallery() {
  return (
    <I18nProvider locale="id-ID">
    <main className="mx-auto flex max-w-3xl flex-col gap-10 p-8">
      <h1 className="font-display text-h1 text-ui-ink">Galeri komponen</h1>
      {titles.map((title) => (
        <section key={title} aria-labelledby={`h-${title}`} data-component={title} className="flex flex-col gap-6 rounded-lg border-2 border-ui-line bg-ui-surface p-6">
          <h2 id={`h-${title}`} className="font-display text-h2 text-ui-ink">
            {title}
          </h2>
          {stories
            .filter((s) => s.title === title)
            .map((s) => (
              <div key={s.id} data-story={s.id} className="flex flex-col gap-2">
                <h3 className="text-caption font-semibold text-ui-ink-2">{s.name}</h3>
                <div className="flex flex-wrap items-start gap-4">{createElement(s.render)}</div>
              </div>
            ))}
        </section>
      ))}
    </main>
    </I18nProvider>
  );
}

const root = document.getElementById('root');
if (root) createRoot(root).render(<Gallery />);
void document.fonts.ready.then(() => {
  (window as unknown as { __galleryReady: boolean }).__galleryReady = true;
});
