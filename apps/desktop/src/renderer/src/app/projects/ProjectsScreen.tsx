import { Button, Dialog, EmptyState, IconButton, LobbyBackdrop, Mascot, Menu, Select, TextField, ToggleButton, ToggleGroup, toastQueue } from '@gerak/ui';
import { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import { useTranslation } from 'react-i18next';
import { Link, useNavigate } from 'react-router';
import type { ProjectSummaryData } from '@gerak/ipc-contract';
import { formatRelative } from '../../i18n/format';
import type { Locale } from '../../i18n';
import { invoke } from '../../lib/api';
import { uiStore, useUiState } from '../uiStore';
import { useWindow } from './useWindow';

type SortKey = 'updated' | 'created' | 'title' | 'duration';
const SORTS: readonly SortKey[] = ['updated', 'created', 'title', 'duration'];
const ASPECTS = ['9:16', '16:9', '1:1', '4:5'] as const;
const DEFAULT_SORT: SortKey = 'updated';
const ALL = 'all';
const GRID = 'grid';
const LIST = 'list';
const UNDO_MS = 8000;
const GAP = 16;
const MASCOT_SLEEPY = 'sleepy' as const;
const MASCOT_OOPS = 'oops' as const;

const sorters: Record<SortKey, (a: ProjectSummaryData, b: ProjectSummaryData) => number> = {
  updated: (a, b) => b.updatedAt.localeCompare(a.updatedAt),
  created: (a, b) => b.createdAt.localeCompare(a.createdAt),
  title: (a, b) => a.title.localeCompare(b.title, undefined, { sensitivity: 'base' }),
  duration: (a, b) => b.durationSec - a.durationSec,
};

const Dots = () => (
  <svg viewBox="0 0 16 16" fill="currentColor">
    <circle cx="3" cy="8" r="1.500" /><circle cx="8" cy="8" r="1.500" /><circle cx="13" cy="8" r="1.500" />
  </svg>
);

/** Pustaka proyek (docs/06 §4.9): cari, filter rasio, sortir, grid/daftar, menu kartu, dan penghapusan dengan Batalkan. */
export function ProjectsScreen() {
  const { t, i18n } = useTranslation();
  const navigate = useNavigate();
  const { projectsView: view } = useUiState();
  const [projects, setProjects] = useState<ProjectSummaryData[] | undefined>();
  const [failed, setFailed] = useState(false);
  const [query, setQuery] = useState('');
  const [aspect, setAspect] = useState<string>(ALL);
  const [sort, setSort] = useState<SortKey>(DEFAULT_SORT);
  const [hidden, setHidden] = useState<ReadonlySet<string>>(new Set());
  const [renaming, setRenaming] = useState<ProjectSummaryData | undefined>();
  const [newTitle, setNewTitle] = useState('');
  const scroller = useRef<HTMLDivElement>(null);

  const load = useCallback(async () => {
    try {
      setProjects(await invoke('project:list', {}));
      setFailed(false);
    } catch {
      setFailed(true);
    }
  }, []);
  useEffect(() => {
    let alive = true;
    invoke('project:list', {}).then(
      (list) => alive && setProjects(list),
      () => alive && setFailed(true),
    );
    return () => {
      alive = false;
    };
  }, []);

  const visible = useMemo(() => {
    const q = query.trim().toLowerCase();
    return (projects ?? [])
      .filter((p) => !hidden.has(p.id) && (aspect === ALL || p.aspect === aspect) && (q === '' || p.title.toLowerCase().includes(q)))
      .sort(sorters[sort]);
  }, [projects, hidden, aspect, query, sort]);

  const isGrid = view === GRID;
  const win = useWindow(scroller, { count: visible.length, rowHeight: isGrid ? 168 : 76, minColumnWidth: isGrid ? 220 : 10_000, gap: isGrid ? GAP : 0 });
  const columns = isGrid ? win.columns : 1;
  const rowHeight = isGrid ? 168 : 76;

  const error = (key: string) => toastQueue.add({ kind: 'error', title: t(key) });

  function remove(p: ProjectSummaryData) {
    setHidden((h) => new Set(h).add(p.id));
    const unhide = () => setHidden((h) => { const n = new Set(h); n.delete(p.id); return n; });
    toastQueue.add({
      kind: 'info',
      title: t('projects.deleted', { title: p.title }),
      action: { label: t('projects.undo'), onPress: unhide },
      timeout: UNDO_MS,
      // Dihapus sungguhan (ke Tempat Sampah OS) baru saat toast hilang tanpa dibatalkan.
      onClose: (reason) => {
        if (reason === 'action') return;
        void invoke('project:delete', { id: p.id }).then(
          () => load().then(unhide),
          () => {
            unhide();
            error('projects.errors.delete');
          },
        );
      },
    });
  }

  async function duplicate(p: ProjectSummaryData) {
    try {
      await invoke('project:duplicate', { id: p.id });
      await load();
    } catch {
      error('projects.errors.duplicate');
    }
  }

  async function saveRename(close: () => void) {
    if (!renaming) return;
    const title = newTitle.trim();
    if (title === '' || title === renaming.title) return close();
    try {
      await invoke('project:rename', { id: renaming.id, title });
      await load();
      close();
    } catch {
      error('projects.errors.rename');
    }
  }

  function onAction(p: ProjectSummaryData, action: string) {
    if (action === 'open') void navigate(`/project/${p.id}/studio`);
    else if (action === 'rename') {
      setNewTitle(p.title);
      setRenaming(p);
    } else if (action === 'duplicate') void duplicate(p);
    else if (action === 'delete') remove(p);
  }

  const chooseSort = (k: string | null) => setSort(SORTS.find((s) => s === k) ?? DEFAULT_SORT);
  const aspectOptions = [{ id: ALL, label: t('projects.aspectAll') }, ...ASPECTS.map((a) => ({ id: a, label: a }))];
  const sortOptions = SORTS.map((k) => ({ id: k, label: t(`projects.sort.${k}`) }));
  const locale = (i18n.language === 'en' ? 'en' : 'id') as Locale;

  /** Posisi mutlak sel (baris/kolom) di dalam jendela virtual; `li` langsung di bawah `ul` agar struktur daftar sah. */
  function placement(index: number) {
    const row = Math.floor(index / columns);
    const col = index % columns;
    const gap = isGrid ? GAP : 0;
    return {
      top: row * rowHeight,
      height: rowHeight - (isGrid ? GAP : 8),
      width: `calc((100% - ${gap * (columns - 1)}px) / ${columns})`,
      left: `calc(${col} * ((100% - ${gap * (columns - 1)}px) / ${columns} + ${gap}px))`,
    };
  }

  function card(p: ProjectSummaryData, index: number) {
    const menuItems = ['open', 'rename', 'duplicate', 'delete'].map((id) => ({ id, label: t(`projects.menuItems.${id}`), ...(id === 'delete' ? { isDanger: true, separatorBefore: true } : {}) }));
    const when = formatRelative(new Date(p.updatedAt), new Date(), locale);
    const meta = t('projects.meta', { ratio: p.aspect, seconds: Math.round(p.durationSec), when });
    return (
      <li key={p.id} aria-setsize={visible.length} aria-posinset={index + 1} className="absolute" style={placement(index)}>
        <button
          type="button"
          onClick={() => onAction(p, 'open')}
          className={`flex size-full ${isGrid ? 'flex-col justify-end' : 'items-center'} gap-1 rounded-lg border-2 border-ui-shadow-hard bg-ui-raised p-4 pr-12 text-left shadow-[0_3px_0_var(--color-shadow-hard)] outline-none focus-visible:ring-2 focus-visible:ring-ui-focus focus-visible:ring-offset-2 focus-visible:ring-offset-ui-surface`}
        >
          {p.thumbUrl ? <img src={p.thumbUrl} alt="" className={isGrid ? 'mb-2 h-20 w-full rounded-md object-cover' : 'mr-3 h-12 w-20 rounded-md object-cover'} /> : null}
          <span className="flex min-w-0 flex-col">
            <span className="truncate text-label font-bold text-ui-ink">{p.title}</span>
            <span className="truncate text-caption text-ui-ink-2">{meta}</span>
          </span>
        </button>
        <div className="absolute right-2 top-2">
          <Menu
            aria-label={t('projects.menu', { title: p.title })}
            trigger={<IconButton aria-label={t('projects.menu', { title: p.title })} icon={<Dots />} noTooltip />}
            items={menuItems}
            onAction={(id) => onAction(p, id)}
          />
        </div>
      </li>
    );
  }

  const shown = visible.slice(win.start * columns, win.end * columns);

  return (
    <div className="relative isolate flex h-full flex-col gap-4 p-8">
      <LobbyBackdrop />
      <h1 className="font-display text-h1 text-ui-ink">{t('screen.projects.title')}</h1>
      <div className="flex flex-wrap items-end gap-3">
        <div className="min-w-56 flex-1">
          <TextField label={t('projects.searchLabel')} placeholder={t('projects.searchPlaceholder')} value={query} onChange={setQuery} />
        </div>
        <div className="w-40">
          <Select label={t('projects.aspectLabel')} placeholder={t('projects.aspectAll')} options={aspectOptions} selectedKey={aspect} onSelectionChange={(k) => setAspect(k ?? ALL)} />
        </div>
        <div className="w-52">
          <Select label={t('projects.sortLabel')} placeholder={t('projects.sortPlaceholder')} options={sortOptions} selectedKey={sort} onSelectionChange={chooseSort} />
        </div>
        <ToggleGroup aria-label={t('projects.view')} selectionMode="single" disallowEmptySelection selectedKeys={[view]} onSelectionChange={(keys) => uiStore.set({ projectsView: [...keys][0] === LIST ? LIST : GRID })}>
          <ToggleButton id={GRID}>{t('projects.viewGrid')}</ToggleButton>
          <ToggleButton id={LIST}>{t('projects.viewList')}</ToggleButton>
        </ToggleGroup>
      </div>
      <p role="status" className="text-caption text-ui-ink-2">
        {projects ? t('projects.count', { count: visible.length }) : ''}
      </p>

      {failed ? <p role="alert" className="text-body text-ui-danger">{t('projects.loadFailed')}</p> : null}
      {projects === undefined && !failed ? <p role="status" className="text-body text-ui-ink-2">{t('projects.loading')}</p> : null}

      {projects && projects.length === 0 && hidden.size === 0 ? (
        <EmptyState
          title={t('projects.empty.title')}
          description={t('projects.empty.body')}
          illustration={<Mascot expression={MASCOT_SLEEPY} />}
          action={
            <Link to="/" className="inline-flex h-10 items-center rounded-md border-2 border-ui-shadow-hard bg-ui-accent px-4 text-label font-semibold text-ui-on-accent shadow-[0_4px_0_var(--color-shadow-hard)] outline-none focus-visible:ring-2 focus-visible:ring-ui-focus focus-visible:ring-offset-2 focus-visible:ring-offset-ui-surface">
              {t('projects.empty.action')}
            </Link>
          }
        />
      ) : null}
      {projects && projects.length > 0 && visible.length === 0 ? (
        <EmptyState
          title={t('projects.noResults.title')}
          description={t('projects.noResults.body')}
          illustration={<Mascot expression={MASCOT_OOPS} />}
          action={
            <Button
              variant="secondary"
              onPress={() => {
                setQuery('');
                setAspect(ALL);
              }}
            >
              {t('projects.noResults.action')}
            </Button>
          }
        />
      ) : null}

      {/* Jendela virtual: hanya baris yang terlihat yang dirender. `tabIndex=0` agar daftar dapat digulir dengan keyboard. */}
      <div ref={scroller} data-testid="project-scroller" className={`min-h-0 flex-1 overflow-auto ${visible.length === 0 ? 'hidden' : ''}`} role="region" aria-label={t('projects.listLabel')}>
        <ul className="relative" style={{ height: win.totalHeight }}>
          {shown.map((p, i) => card(p, win.start * columns + i))}
        </ul>
      </div>

      <Dialog isOpen={renaming !== undefined} onOpenChange={(o) => !o && setRenaming(undefined)} title={t('projects.rename.title')} size="sm">
        {(close) => (
          <form
            className="flex flex-col gap-4"
            onSubmit={(e) => {
              e.preventDefault();
              void saveRename(close);
            }}
          >
            <TextField label={t('projects.rename.label')} value={newTitle} maxLength={120} onChange={setNewTitle} />
            <div className="flex justify-end gap-3">
              <Button variant="ghost" onPress={close}>
                {t('projects.rename.cancel')}
              </Button>
              <Button type="submit" variant="primary" isDisabled={newTitle.trim() === ''}>
                {t('projects.rename.save')}
              </Button>
            </div>
          </form>
        )}
      </Dialog>
    </div>
  );
}
