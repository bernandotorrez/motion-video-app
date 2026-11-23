import { Button } from '@gerak/ui';
import { useEffect, useRef, useState, type KeyboardEvent } from 'react';
import { useTranslation } from 'react-i18next';

const STORAGE_KEY = 'gerak:academy:completed:v1';

interface LessonMeta {
  id: string;
  track: 'foundation' | 'principles' | 'production';
}

const LESSONS: readonly LessonMeta[] = [
  { id: 'l1', track: 'foundation' },
  { id: 'l2', track: 'foundation' },
  { id: 'l3', track: 'foundation' },
  { id: 'l4', track: 'foundation' },
  { id: 'l5', track: 'principles' },
  { id: 'l6', track: 'principles' },
  { id: 'l7', track: 'principles' },
  { id: 'l8', track: 'principles' },
  { id: 'l9', track: 'production' },
  { id: 'l10', track: 'production' },
  { id: 'l11', track: 'production' },
  { id: 'l12', track: 'production' },
];

function readCompleted(): Set<string> {
  try {
    const raw = localStorage.getItem(STORAGE_KEY);
    if (!raw) return new Set();
    const parsed = JSON.parse(raw) as unknown;
    return Array.isArray(parsed) ? new Set(parsed.filter((x): x is string => typeof x === 'string')) : new Set();
  } catch {
    return new Set();
  }
}

function saveCompleted(ids: ReadonlySet<string>) {
  try {
    localStorage.setItem(STORAGE_KEY, JSON.stringify([...ids]));
  } catch {
    // abaikan bila storage diblokir
  }
}

/** Akademi Gerak (T-171): 12 pelajaran gerak interaktif ramah keyboard + coach mark Escape-dismissable. */
export function AcademyScreen() {
  const { t } = useTranslation();
  const [selectedId, setSelectedId] = useState<string>(LESSONS[0]!.id);
  const [completed, setCompleted] = useState<Set<string>>(() => readCompleted());
  const [coachOpen, setCoachOpen] = useState(false);
  const coachTriggerWrapRef = useRef<HTMLDivElement>(null);

  const selected = LESSONS.find((l) => l.id === selectedId) ?? LESSONS[0]!;

  useEffect(() => {
    if (!coachOpen) return;
    const onKey = (e: globalThis.KeyboardEvent) => {
      if (e.key === 'Escape') {
        e.preventDefault();
        setCoachOpen(false);
        coachTriggerWrapRef.current?.querySelector('button')?.focus();
      }
    };
    window.addEventListener('keydown', onKey);
    return () => window.removeEventListener('keydown', onKey);
  }, [coachOpen]);

  const toggleDone = (id: string) => () => {
    setCompleted((cur) => {
      const next = new Set(cur);
      if (next.has(id)) next.delete(id);
      else next.add(id);
      saveCompleted(next);
      return next;
    });
  };

  const selectLesson = (id: string) => () => setSelectedId(id);

  const onListKeyDown = (idx: number) => (e: KeyboardEvent<HTMLButtonElement>) => {
    if (e.key === 'ArrowDown') {
      e.preventDefault();
      const next = LESSONS[(idx + 1) % LESSONS.length]!;
      setSelectedId(next.id);
    } else if (e.key === 'ArrowUp') {
      e.preventDefault();
      const prev = LESSONS[(idx - 1 + LESSONS.length) % LESSONS.length]!;
      setSelectedId(prev.id);
    }
  };

  const openCoach = () => setCoachOpen(true);
  const closeCoach = () => {
    setCoachOpen(false);
    coachTriggerWrapRef.current?.querySelector('button')?.focus();
  };

  return (
    <div className="mx-auto flex max-w-5xl flex-col gap-6 p-8">
      <header className="flex flex-wrap items-end justify-between gap-4">
        <div className="flex flex-col gap-1">
          <h1 className="font-display text-h1 text-ui-ink">{t('nav.academy')}</h1>
          <p className="text-body text-ui-ink-2">{t('academy.subtitle')}</p>
        </div>
        <div ref={coachTriggerWrapRef} className="flex items-center gap-3">
          <p role="status" className="text-label font-semibold text-ui-ink">
            {t('academy.progress', { done: completed.size, total: LESSONS.length })}
          </p>
          <Button size="sm" variant="secondary" onPress={openCoach}>
            {t('academy.openCoach')}
          </Button>
        </div>
      </header>

      {coachOpen ? (
        <section
          aria-label={t('academy.coachTitle')}
          data-testid="academy-coach-mark"
          className="flex flex-wrap items-center justify-between gap-3 rounded-lg border-2 border-ui-accent bg-ui-overlay p-4"
        >
          <div className="flex flex-col gap-1">
            <h2 className="font-display text-label font-bold text-ui-ink">{t('academy.coachTitle')}</h2>
            <p className="text-body text-ui-ink">{t('academy.coachBody')}</p>
          </div>
          <Button size="sm" variant="ghost" onPress={closeCoach}>
            {t('academy.closeCoach')}
          </Button>
        </section>
      ) : null}

      <div className="grid grid-cols-1 gap-6 md:grid-cols-[20rem_1fr]">
        <nav aria-label={t('academy.listLabel')}>
          <ol className="flex flex-col gap-1.5">
            {LESSONS.map((lesson, idx) => {
              const active = lesson.id === selected.id;
              const isDone = completed.has(lesson.id);
              return (
                <li key={lesson.id}>
                  <button
                    type="button"
                    aria-current={active ? 'step' : undefined}
                    onClick={selectLesson(lesson.id)}
                    onKeyDown={onListKeyDown(idx)}
                    className={`flex w-full items-center justify-between gap-2 rounded-md border px-3 py-2 text-left text-caption outline-none focus-visible:ring-2 focus-visible:ring-ui-focus ${
                      active ? 'border-ui-accent bg-ui-overlay font-bold text-ui-ink' : 'border-ui-line bg-ui-surface text-ui-ink-2 hover:text-ui-ink'
                    }`}
                  >
                    <span className="truncate">{t(`academy.lessons.${lesson.id}.title`)}</span>
                    {isDone ? (
                      <svg aria-hidden="true" viewBox="0 0 16 16" className="size-4 shrink-0 fill-none stroke-current text-ui-accent-text" strokeWidth="2.2">
                        <path d="M3 8.5 6.5 12 13 4.5" />
                      </svg>
                    ) : null}
                  </button>
                </li>
              );
            })}
          </ol>
        </nav>

        <article className="flex flex-col gap-4 rounded-lg border-2 border-ui-line bg-ui-raised p-6">
          <div className="flex flex-wrap items-center justify-between gap-2">
            <span className="rounded-sm border border-ui-line bg-ui-surface px-2 py-0.5 text-caption font-semibold text-ui-ink-2">
              {t(`academy.tracks.${selected.track}`)}
            </span>
            <Button size="sm" variant={completed.has(selected.id) ? 'secondary' : 'primary'} onPress={toggleDone(selected.id)}>
              {completed.has(selected.id) ? t('academy.completed') : t('academy.markDone')}
            </Button>
          </div>
          <h2 className="font-display text-h2 text-ui-ink">{t(`academy.lessons.${selected.id}.title`)}</h2>
          <p className="text-body text-ui-ink">{t(`academy.lessons.${selected.id}.summary`)}</p>
          <div className="rounded-md border border-ui-line bg-ui-surface p-4">
            <h3 className="pb-1 text-label font-bold text-ui-ink">{t('academy.practiceHeading')}</h3>
            <p className="text-body text-ui-ink-2">{t(`academy.lessons.${selected.id}.practice`)}</p>
          </div>
        </article>
      </div>
    </div>
  );
}
