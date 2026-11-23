import { Button, TextField } from '@gerak/ui';
import { ALL_THEMES, type ThemeCategory, type ThemeDefinition } from '@gerak/themes';
import { useEffect, useState, type CSSProperties } from 'react';
import { useTranslation } from 'react-i18next';
import { useNavigate } from 'react-router';
import { homeOptionsStore, type ThemeOption } from '../home/homeOptions';

type FilterCategory = 'all' | ThemeCategory;

const CATEGORIES: readonly { id: FilterCategory; key: string }[] = [
  { id: 'all', key: 'themes.categories.all' },
  { id: '2d', key: 'themes.categories.2d' },
  { id: '3d', key: 'themes.categories.3d' },
  { id: 'kids', key: 'themes.categories.kids' },
  { id: 'typography', key: 'themes.categories.typography' },
  { id: 'data', key: 'themes.categories.data' },
  { id: 'business', key: 'themes.categories.business' },
  { id: 'artistic', key: 'themes.categories.artistic' },
];

function isReducedMotionActive(): boolean {
  if (typeof document !== 'undefined' && document.documentElement.getAttribute('data-reduced-motion') === 'true') {
    return true;
  }
  if (typeof window !== 'undefined' && typeof window.matchMedia === 'function') {
    return window.matchMedia('(prefers-reduced-motion: reduce)').matches;
  }
  return false;
}

/** Kartu tema dengan pratinjau animasi SVG yang hanya bergerak saat hover/fokus & bukan mode kurangi gerak (T-075). */
function ThemeGalleryCard({
  theme,
  lang,
  onUse,
}: {
  theme: ThemeDefinition;
  lang: 'id' | 'en';
  onUse: (id: ThemeDefinition['id']) => void;
}) {
  const { t } = useTranslation();
  const [active, setActive] = useState(false);
  const [tick, setTick] = useState(0);
  const reduced = isReducedMotionActive();
  const animating = active && !reduced;

  useEffect(() => {
    if (!animating) return;
    let raf = 0;
    const step = () => {
      setTick((n) => (n + 1) % 120);
      raf = requestAnimationFrame(step);
    };
    raf = requestAnimationFrame(step);
    return () => cancelAnimationFrame(raf);
  }, [animating]);

  const palette = theme.tokens.palette;
  const bg = palette['bg'] ?? '#0f172a';
  const surface = palette['surface'] ?? '#1e293b';
  const primary = palette['primary'] ?? '#3b82f6';
  const accent = palette['accent'] ?? '#f59e0b';
  const accent2 = palette['accent2'] ?? '#10b981';
  const ink = palette['ink'] ?? '#f8fafc';
  const bobOffset = animating ? Math.sin((tick / 120) * Math.PI * 2) * 5 : 0;
  const orbTransform = `translate(0 ${bobOffset.toFixed(2)})`;
  const swatchColors = [bg, primary, accent, accent2, ink];
  const handleEnter = () => setActive(true);
  const handleLeave = () => {
    setActive(false);
    setTick(0);
  };
  const handleSelect = () => onUse(theme.id);
  const previewLabel = animating ? t('themes.previewPlaying') : t('themes.previewIdle');

  return (
    <article className="flex flex-col justify-between gap-3 rounded-lg border-2 border-ui-line bg-ui-surface p-4 shadow-[0_3px_0_var(--color-shadow-hard)] transition-colors hover:border-ui-accent focus-within:border-ui-accent">
      <div className="flex flex-col gap-3">
        <button
          type="button"
          data-testid={`theme-card-${theme.id}`}
          data-animating={animating ? 'true' : 'false'}
          onMouseEnter={handleEnter}
          onMouseLeave={handleLeave}
          onFocus={handleEnter}
          onBlur={handleLeave}
          onClick={handleSelect}
          className="relative h-36 w-full overflow-hidden rounded-md border border-ui-line text-left outline-none focus-visible:ring-2 focus-visible:ring-ui-focus"
          style={{ backgroundColor: bg }}
        >
          <svg aria-hidden="true" viewBox="0 0 240 120" className="h-full w-full">
            <rect x="0" y="0" width="240" height="120" fill={bg} />
            <rect x="14" y="16" width="124" height="88" rx={Math.min(18, theme.tokens.radius)} fill={surface} />
            <g transform={orbTransform}>
              <circle cx="192" cy="54" r="24" fill={primary} />
              <polygon points="164,96 220,96 192,66" fill={accent} fillOpacity="0.9" />
            </g>
            <rect x="26" y="34" width="84" height="12" rx="4" fill={ink} />
            <rect x="26" y="54" width="66" height="8" rx="4" fill={accent2} />
            <rect x="26" y="74" width="44" height="16" rx="6" fill={primary} />
          </svg>
          <span className="sr-only">{previewLabel}</span>
          {theme.requires3d ? (
            <span className="absolute right-2 top-2 rounded-sm bg-ui-surface/90 px-2 py-0.5 text-caption font-bold text-ui-ink">
              {t('themes.badge3d')}
            </span>
          ) : null}
        </button>

        <div className="flex items-start justify-between gap-2">
          <h2 className="font-display text-h3 text-ui-ink">{theme.name[lang]}</h2>
          <span className="rounded-sm bg-ui-raised px-2 py-0.5 text-caption text-ui-ink-2">
            {t(`themes.categories.${theme.category}`)}
          </span>
        </div>

        <p className="text-caption text-ui-ink-2">{theme.description[lang]}</p>

        <div className="flex items-center gap-1.5" aria-label={t('themes.paletteLabel')}>
          {swatchColors.map((hex, i) => (
            <span
              key={`${theme.id}-sw-${i}`}
              className="size-5 rounded-full border border-ui-line"
              style={{ backgroundColor: hex } satisfies CSSProperties}
            />
          ))}
        </div>
      </div>

      <Button variant="primary" onPress={handleSelect}>
        {t('themes.useTheme')}
      </Button>
    </article>
  );
}

/** Galeri 12 Tema Visual (T-075): grid kategori, pratinjau animasi saat hover/fokus (hormat reducedMotion), "Gunakan tema ini". */
export function ThemesScreen() {
  const { t, i18n } = useTranslation();
  const navigate = useNavigate();
  const lang = (i18n.language ?? 'id').startsWith('en') ? 'en' : 'id';
  const [category, setCategory] = useState<FilterCategory>('all');
  const [query, setQuery] = useState('');

  useEffect(() => {
    document.title = `${t('nav.themes')} · ${t('app.title')}`;
  }, [t, i18n.language]);

  const normalized = query.trim().toLowerCase();
  const visibleThemes = ALL_THEMES.filter((theme) => {
    if (category !== 'all' && theme.category !== category) return false;
    if (!normalized) return true;
    return (
      theme.name[lang].toLowerCase().includes(normalized) ||
      theme.description[lang].toLowerCase().includes(normalized) ||
      theme.id.toLowerCase().includes(normalized)
    );
  });

  const handleUseTheme = (id: ThemeDefinition['id']) => {
    homeOptionsStore.set({ themeId: id as ThemeOption });
    void navigate('/');
  };

  const handleCategoryPress = (id: FilterCategory) => () => setCategory(id);

  return (
    <div className="mx-auto flex max-w-6xl flex-col gap-6 p-6 md:p-8">
      <header className="flex flex-col gap-1">
        <h1 className="font-display text-h1 text-ui-ink">{t('nav.themes')}</h1>
        <p className="text-body text-ui-ink-2">{t('themes.subtitle', { count: ALL_THEMES.length })}</p>
      </header>

      <div className="flex flex-wrap items-end justify-between gap-4">
        <div className="flex flex-wrap gap-2" role="group" aria-label={t('themes.filterLabel')}>
          {CATEGORIES.map((c) => (
            <Button
              key={c.id}
              size="sm"
              variant={category === c.id ? 'primary' : 'secondary'}
              onPress={handleCategoryPress(c.id)}
            >
              {t(c.key)}
            </Button>
          ))}
        </div>
        <div className="w-full sm:w-64">
          <TextField label={t('themes.search')} value={query} onChange={setQuery} />
        </div>
      </div>

      {visibleThemes.length === 0 ? (
        <p className="rounded-md border border-dashed border-ui-line p-8 text-center text-body text-ui-ink-2">
          {t('themes.empty')}
        </p>
      ) : (
        <div className="grid gap-5 sm:grid-cols-2 lg:grid-cols-3">
          {visibleThemes.map((theme) => (
            <ThemeGalleryCard key={theme.id} theme={theme} lang={lang} onUse={handleUseTheme} />
          ))}
        </div>
      )}
    </div>
  );
}
