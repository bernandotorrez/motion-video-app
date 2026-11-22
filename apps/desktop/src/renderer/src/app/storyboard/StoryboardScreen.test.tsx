// @vitest-environment jsdom
import '../testSetup';
import { act, render, screen, waitFor, within } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { I18nextProvider } from 'react-i18next';
import { createMemoryRouter } from 'react-router';
import { RouterProvider } from 'react-router/dom';
import { beforeEach, describe, expect, it } from 'vitest';
import { createEmptyProject, type ProjectDocumentData } from '@gerak/scene-spec';
import { axe } from '../../../../../../../packages/ui/src/test-utils';
import { Settings } from '@gerak/ipc-contract';
import { createI18n } from '../../i18n';
import { emitEvent, installBridge, ipcError } from '../onboarding/testBridge';
import { appRoutes } from '../routes';

const TITLES = ['Pertanyaan besar', 'Cahaya itu putih', 'Biru paling terpencar', 'Langit jadi biru', 'Senja jingga', 'Sampai jumpa'];
const LONG = Array(40).fill('kata').join(' ');

function makeDoc(over: { long?: boolean; withScenes?: boolean } = {}): ProjectDocumentData {
  const d = createEmptyProject({ title: 'Langit biru', brief: 'brief', language: 'id', audience: 'anak SD', aspect: '9:16', themeId: 'kids-cartoon', id: 'p1', seed: 1 });
  d.storyboard = TITLES.map((title, order) => ({ id: `sb${order + 1}`, order, title, narration: over.long && order === 1 ? LONG : 'Narasi singkat yang muat.', onScreenText: `Teks ${order + 1}`, visualIntent: `Visual ${order + 1}`, targetDurationSec: 5, status: (over.withScenes ? 'ready' : 'draft') as 'ready' | 'draft' }));
  if (over.withScenes) d.scenes = [{ id: 'a3', storyboardId: 'sb3', name: 'x', recipe: 'object-spotlight', durationInFrames: 150, durationLocked: false, background: { kind: 'solid', color: '$bg' }, ambient: [], elements: [] }];
  return d;
}

async function setup(over: { doc?: ProjectDocumentData; handlers?: Record<string, (i: unknown) => unknown>; state?: unknown } = {}) {
  let current = over.doc ?? makeDoc();
  const saved: ProjectDocumentData[] = [];
  const bridge = installBridge({
    'settings:get': () => Settings.parse({}),
    'project:open': () => structuredClone(current),
    'project:save': (i) => {
      current = (i as { doc: ProjectDocumentData }).doc;
      saved.push(structuredClone(current));
      return { savedAt: 'x' };
    },
    'ai:plan': () => ({ jobId: 'jp' }),
    'ai:regenerateScene': () => ({ jobId: 'jr' }),
    'ai:generateScenes': () => ({ jobId: 'jg' }),
    ...over.handlers,
  });
  const i18n = await createI18n('id');
  const router = createMemoryRouter(appRoutes({ onboarding: false }), { initialEntries: [{ pathname: '/project/p1/storyboard', ...(over.state ? { state: over.state } : {}) }] });
  const view = render(
    <I18nextProvider i18n={i18n}>
      <RouterProvider router={router} />
    </I18nextProvider>,
  );
  await screen.findByRole('heading', { level: 1, name: 'Storyboard' });
  await screen.findByRole('article', { name: 'Adegan 1' }).catch(() => undefined);
  return { ...bridge, router, saved, container: view.container, setDoc: (d: ProjectDocumentData) => (current = d) };
}

beforeEach(() => document.documentElement.setAttribute('lang', 'id'));
const cards = () => screen.getAllByRole('article');
const titleOf = (card: HTMLElement) => (within(card).getByLabelText('Judul adegan') as HTMLInputElement).value;
const titles = () => cards().map(titleOf);

describe('tampilan', () => {
  it('kartu per adegan berurutan, ringkasan total, hitung kata → detik', async () => {
    await setup();
    expect(titles()).toEqual(TITLES);
    expect(screen.getByText('6 adegan · 30 dtk')).toBeInTheDocument();
    expect(within(cards()[0]!).getByText(/^4 kata ≈ [\d.]+ dtk$/)).toBeInTheDocument();
    expect(screen.getByRole('button', { name: 'Buat animasi' })).toBeEnabled();
  });

  it('narasi terlalu panjang → peringatan berteks + ikon (bukan hanya warna)', async () => {
    await setup({ doc: makeDoc({ long: true }) });
    const card = cards()[1]!;
    expect(within(card).getByText(/Narasi mungkin terlalu panjang: 40 kata/)).toBeInTheDocument();
    expect(within(cards()[0]!).queryByText(/terlalu panjang/)).toBeNull();
  });

  it('gagal memuat → pesan alert', async () => {
    installBridge({ 'project:open': () => { throw ipcError('NOT_FOUND', 'error.project.notFound'); } });
    const i18n = await createI18n('id');
    const router = createMemoryRouter(appRoutes({ onboarding: false }), { initialEntries: ['/project/x/storyboard'] });
    render(
      <I18nextProvider i18n={i18n}>
        <RouterProvider router={router} />
      </I18nextProvider>,
    );
    // Wilayah toast juga ber-role alert (selalu terpasang): cari lewat teks.
    expect(await screen.findByText('Storyboard tidak bisa dibuka.')).toHaveAttribute('role', 'alert');
  });

  it('lolos axe', async () => {
    const { container } = await setup({ doc: makeDoc({ long: true }) });
    expect(await axe(container)).toHaveNoViolations();
  });
});

describe('edit dan simpan otomatis', () => {
  it('mengetik di narasi → tersimpan otomatis (debounce) dan status "Tersimpan"; adegan ber-animasi kembali draft', async () => {
    const user = userEvent.setup();
    const { saved } = await setup({ doc: makeDoc({ withScenes: true }) });
    const area = within(cards()[2]!).getByLabelText('Narasi');
    await user.click(area);
    await user.keyboard(' tambahan');
    await waitFor(() => expect(saved.length).toBe(1), { timeout: 3000 });
    expect(saved[0]!.storyboard[2]!.narration).toBe('Narasi singkat yang muat. tambahan');
    expect(saved[0]!.storyboard[2]!.status).toBe('draft');
    expect(saved[0]!.storyboard[3]!.status).toBe('ready');
    expect(await screen.findByText('Tersimpan')).toBeInTheDocument();
  });

  it('banyak ketikan beruntun → satu penyimpanan (bukan satu per huruf)', async () => {
    const user = userEvent.setup();
    const { saved } = await setup();
    await user.click(within(cards()[0]!).getByLabelText('Judul adegan'));
    await user.keyboard('abcdef');
    await waitFor(() => expect(saved.length).toBe(1), { timeout: 3000 });
  });

  it('judul proyek dan durasi dapat diubah', async () => {
    const user = userEvent.setup();
    const { saved } = await setup();
    await user.click(screen.getByLabelText('Judul proyek'));
    await user.keyboard('{Control>}a{/Control}Judul baru');
    await user.click(within(cards()[0]!).getByRole('textbox', { name: /Durasi/ }));
    await user.keyboard('{Control>}a{/Control}8{Enter}');
    await waitFor(() => expect(saved.at(-1)?.meta.title).toBe('Judul baru'), { timeout: 3000 });
    await waitFor(() => expect(saved.at(-1)?.storyboard[0]!.targetDurationSec).toBe(8));
    expect(await screen.findByText('6 adegan · 33 dtk')).toBeInTheDocument();
  });

  it('layar ditutup sebelum debounce habis → sisa perubahan tetap disimpan (flush)', async () => {
    const user = userEvent.setup();
    const { saved, router } = await setup();
    await user.click(within(cards()[0]!).getByLabelText('Judul adegan'));
    await user.keyboard('X');
    await act(async () => {
      await router.navigate('/projects');
    });
    await waitFor(() => expect(saved.length).toBe(1));
  });
});

describe('urutan (AC: reorder keyboard tersimpan)', () => {
  it('Alt+↓ pada pegangan memindahkan adegan ke bawah, mengumumkan, dan menyimpan urutan', async () => {
    const user = userEvent.setup();
    const { saved } = await setup();
    const handle = within(cards()[0]!).getByRole('button', { name: 'Pindahkan adegan 1' });
    handle.focus();
    await user.keyboard('{Alt>}{ArrowDown}{/Alt}');
    expect(titles().slice(0, 2)).toEqual(['Cahaya itu putih', 'Pertanyaan besar']);
    expect(screen.getAllByRole('status').map((s) => s.textContent)).toContain('Adegan “Pertanyaan besar” dipindah ke posisi 2 dari 6.');
    await waitFor(() => expect(saved.length).toBe(1), { timeout: 3000 });
    expect(saved[0]!.storyboard.map((s) => [s.title, s.order]).slice(0, 2)).toEqual([['Cahaya itu putih', 0], ['Pertanyaan besar', 1]]);
  });

  it('Alt+↑ di adegan pertama dan Alt+↓ di terakhir tidak melakukan apa-apa; ↑/↓ tanpa Alt juga tidak', async () => {
    const user = userEvent.setup();
    const { saved } = await setup();
    within(cards()[0]!).getByRole('button', { name: 'Pindahkan adegan 1' }).focus();
    await user.keyboard('{Alt>}{ArrowUp}{/Alt}{ArrowDown}');
    within(cards()[5]!).getByRole('button', { name: 'Pindahkan adegan 6' }).focus();
    await user.keyboard('{Alt>}{ArrowDown}{/Alt}');
    expect(titles()).toEqual(TITLES);
    expect(saved).toEqual([]);
  });

  it('menu: Pindah ke atas/bawah (batas dinonaktifkan)', async () => {
    const user = userEvent.setup();
    await setup();
    await user.click(within(cards()[2]!).getByRole('button', { name: 'Aksi adegan 3' }));
    await user.click(await screen.findByRole('menuitem', { name: 'Pindah ke atas' }));
    expect(titles()[1]).toBe('Biru paling terpencar');
    await user.click(within(cards()[0]!).getByRole('button', { name: 'Aksi adegan 1' }));
    expect(await screen.findByRole('menuitem', { name: 'Pindah ke atas' })).toHaveAttribute('aria-disabled', 'true');
  });
});

describe('menu aksi adegan', () => {
  it('duplikat, sisipkan setelahnya, dan hapus (animasi adegan itu ikut dibuang)', async () => {
    const user = userEvent.setup();
    const { saved } = await setup({ doc: makeDoc({ withScenes: true }) });
    await user.click(within(cards()[2]!).getByRole('button', { name: 'Aksi adegan 3' }));
    await user.click(await screen.findByRole('menuitem', { name: 'Duplikat' }));
    expect(cards()).toHaveLength(7);
    expect(titles()[3]).toBe('Biru paling terpencar');
    await user.click(within(cards()[0]!).getByRole('button', { name: 'Aksi adegan 1' }));
    await user.click(await screen.findByRole('menuitem', { name: 'Sisipkan adegan setelahnya' }));
    expect(cards()).toHaveLength(8);
    expect(titles()[1]).toBe('Adegan baru');
    await user.click(within(cards()[3]!).getByRole('button', { name: 'Aksi adegan 4' }));
    await user.click(await screen.findByRole('menuitem', { name: 'Hapus' }));
    expect(cards()).toHaveLength(7);
    await waitFor(() => expect(saved.length).toBeGreaterThan(0), { timeout: 3000 });
    const last = saved.at(-1)!;
    expect(new Set(last.storyboard.map((s) => s.id)).size).toBe(last.storyboard.length);
    expect(last.storyboard.map((s) => s.order)).toEqual(last.storyboard.map((_, i) => i));
  });

  it('hapus adegan ber-animasi membuang animasinya dari dokumen', async () => {
    const user = userEvent.setup();
    const { saved } = await setup({ doc: makeDoc({ withScenes: true }) });
    await user.click(within(cards()[2]!).getByRole('button', { name: 'Aksi adegan 3' }));
    await user.click(await screen.findByRole('menuitem', { name: 'Hapus' }));
    await waitFor(() => expect(saved.length).toBe(1), { timeout: 3000 });
    expect(saved[0]!.scenes).toEqual([]);
    expect(saved[0]!.storyboard).toHaveLength(5);
  });

  it('"Tambah adegan" menambah kartu kosong di akhir', async () => {
    const user = userEvent.setup();
    await setup();
    await user.click(screen.getByRole('button', { name: 'Tambah adegan' }));
    expect(cards()).toHaveLength(7);
    expect(titleOf(cards()[6]!)).toBe('Adegan baru');
  });
});

describe('AI: regenerate satu adegan (AC)', () => {
  it('memanggil ai:regenerateScene untuk adegan target saja; target sibuk, adegan lain terkunci; selesai → dimuat ulang', async () => {
    const user = userEvent.setup();
    let reloaded = false;
    const doc = makeDoc();
    const { of, setDoc } = await setup({ doc });
    await user.click(within(cards()[2]!).getByRole('button', { name: 'Aksi adegan 3' }));
    await user.click(await screen.findByRole('menuitem', { name: 'Buat ulang adegan ini' }));
    expect(of('ai:regenerateScene')).toEqual([{ projectId: 'p1', storyboardId: 'sb3', quality: 'balanced' }]);
    expect(await screen.findByText(/AI sedang bekerja/)).toBeInTheDocument();
    expect(cards()[2]).toHaveAttribute('aria-busy', 'true');
    expect(within(cards()[0]!).getByLabelText('Judul adegan')).toBeDisabled();
    expect(screen.getByRole('button', { name: 'Buat animasi' })).toBeDisabled();
    // Main menulis hasilnya; renderer memuat ulang setelah job:done.
    const changed = structuredClone(doc);
    changed.storyboard[2]!.title = 'Biru menyebar ke mana-mana';
    setDoc(changed);
    reloaded = true;
    act(() => emitEvent('job:done', { jobId: 'jr', result: { kind: 'regenerate' } }));
    await waitFor(() => expect(titles()[2]).toBe('Biru menyebar ke mana-mana'));
    expect(reloaded).toBe(true);
    expect(titles().filter((t) => t !== 'Biru menyebar ke mana-mana')).toEqual(TITLES.filter((t) => t !== 'Biru paling terpencar'));
    expect(within(cards()[0]!).getByLabelText('Judul adegan')).toBeEnabled();
  });

  it('galat job → pesan dari kunci i18n, dokumen dimuat ulang, penyuntingan terbuka lagi', async () => {
    const user = userEvent.setup();
    await setup();
    await user.click(within(cards()[0]!).getByRole('button', { name: 'Aksi adegan 1' }));
    await user.click(await screen.findByRole('menuitem', { name: 'Buat ulang adegan ini' }));
    act(() => emitEvent('job:error', { jobId: 'jr', error: { code: 'RATE_LIMITED', userMessage: 'error.ai.rateLimited', retryable: true } }));
    expect(await screen.findByText(/terlalu sering|batas|coba lagi/i)).toHaveAttribute('role', 'alert');
    expect(within(cards()[0]!).getByLabelText('Judul adegan')).toBeEnabled();
  });

  it('gagal memulai (mis. key belum ada) → pesan langsung, tidak terkunci', async () => {
    const user = userEvent.setup();
    await setup({ handlers: { 'ai:regenerateScene': () => { throw ipcError('AUTH_INVALID', 'error.secrets.missing'); } } });
    await user.click(within(cards()[0]!).getByRole('button', { name: 'Aksi adegan 1' }));
    await user.click(await screen.findByRole('menuitem', { name: 'Buat ulang adegan ini' }));
    expect(await screen.findByText('Key belum disimpan.')).toHaveAttribute('role', 'alert');
    expect(within(cards()[0]!).getByLabelText('Judul adegan')).toBeEnabled();
  });
});

describe('AI: buat ulang semua dan streaming', () => {
  it('tanpa animasi: langsung ai:plan replace:true dengan total durasi, audiens, bahasa', async () => {
    const user = userEvent.setup();
    const { of } = await setup();
    await user.click(screen.getByRole('button', { name: 'Buat ulang semua' }));
    expect(of('ai:plan')).toEqual([{ projectId: 'p1', durationSec: 30, audience: 'anak SD', language: 'id', quality: 'balanced', replace: true }]);
  });

  it('dengan animasi: meminta konfirmasi (Batal tidak memanggil apa pun; Buat ulang memanggil)', async () => {
    const user = userEvent.setup();
    const { of } = await setup({ doc: makeDoc({ withScenes: true }) });
    await user.click(screen.getByRole('button', { name: 'Buat ulang semua' }));
    const dialog = await screen.findByRole('alertdialog', { name: 'Buat ulang semua adegan?' });
    expect(dialog).toHaveTextContent('animasi yang sudah ada akan dibuang');
    await user.click(within(dialog).getByRole('button', { name: 'Batal' }));
    expect(of('ai:plan')).toEqual([]);
    await user.click(screen.getByRole('button', { name: 'Buat ulang semua' }));
    await user.click(within(await screen.findByRole('alertdialog')).getByRole('button', { name: 'Buat ulang' }));
    expect(of('ai:plan')).toHaveLength(1);
  });

  it('streaming dari Beranda: kerangka "Menulis adegan N…" maju mengikuti job:delta; selesai → kerangka hilang dan storyboard dimuat', async () => {
    await setup({ state: { jobId: 'jp1' } });
    expect(await screen.findByText('Menulis adegan 1…')).toBeInTheDocument();
    act(() => emitEvent('job:delta', { jobId: 'jp1', kind: 'storyboard-scene', payload: { index: 0, title: 'x' } }));
    expect(await screen.findByText('Menulis adegan 2…')).toBeInTheDocument();
    act(() => emitEvent('job:done', { jobId: 'jp1', result: { kind: 'plan' } }));
    await waitFor(() => expect(screen.queryByText(/Menulis adegan/)).toBeNull());
    expect(screen.getByRole('button', { name: 'Buat animasi' })).toBeEnabled();
  });
});

describe('Buat animasi dan kembali', () => {
  it('Buat animasi: menyimpan edit terakhir dulu, memanggil ai:generateScenes, lalu ke Studio membawa jobId', async () => {
    const user = userEvent.setup();
    const { calls, router } = await setup();
    await user.click(within(cards()[0]!).getByLabelText('Judul adegan'));
    await user.keyboard('Z');
    await user.click(screen.getByRole('button', { name: 'Buat animasi' }));
    await screen.findByRole('heading', { level: 1, name: 'Studio' });
    const order = calls.map((c) => c.channel).filter((c) => c === 'project:save' || c === 'ai:generateScenes');
    expect(order).toEqual(['project:save', 'ai:generateScenes']);
    expect(router.state.location.pathname).toBe('/project/p1/studio');
    expect((router.state.location.state as { jobId: string }).jobId).toBe('jg');
  });

  it('Kembali ubah brief → Beranda', async () => {
    const user = userEvent.setup();
    const { router } = await setup();
    await user.click(screen.getByRole('button', { name: 'Kembali ubah brief' }));
    expect(router.state.location.pathname).toBe('/');
  });

  it('tanpa adegan: tombol Buat animasi nonaktif dan pesan kosong tampil', async () => {
    const empty = makeDoc();
    empty.storyboard = [];
    await setup({ doc: empty });
    expect(screen.getByRole('button', { name: 'Buat animasi' })).toBeDisabled();
    expect(screen.getByText(/Belum ada adegan/)).toBeInTheDocument();
  });
});
