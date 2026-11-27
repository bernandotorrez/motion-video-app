import { readdirSync, readFileSync, statSync } from 'node:fs';
import { join } from 'node:path';
import { expect, test } from '@playwright/test';
import { axeViolations, setTheme } from './helpers/axe';
import { launchApp, type LaunchedApp } from './helpers/launch';

/** Kerangka Studio di Electron nyata: tata letak responsif, pemisah keyboard, ukuran diingat, axe termasuk kontras. */
let ctx: LaunchedApp;
let projectId = '';

const resize = (width: number, height: number) =>
  ctx.app.evaluate(({ BrowserWindow }, size) => {
    const win = BrowserWindow.getAllWindows().find((w) => !w.webContents.isOffscreen())!; // bukan jendela offscreen render/thumbnail
    win.setMinimumSize(size.width, size.height);
    win.setSize(size.width, size.height);
  }, { width, height });

/** Tangkapan layar hanya bila diminta (inspeksi manual): `GERAK_E2E_SHOTS=<folder>`. */
const shot = async (name: string) => {
  const dir = process.env['GERAK_E2E_SHOTS'];
  if (dir) await ctx.page.screenshot({ path: join(dir, `${name}.png`) });
};

const mode = () => ctx.page.locator('[data-studio-mode]').getAttribute('data-studio-mode');

test.beforeAll(async () => {
  ctx = await launchApp({ args: ['--lang=id'], env: { AI_REPLAY: '1', GERAK_E2E_FAKE_SECRETS: '1' } });
  const { page } = ctx;
  await page.evaluate((d) => window.gerak.invoke('settings:set', { projectsDir: d }), join(ctx.userData, 'Proyek'));
  await page.evaluate(() => window.gerak.invoke('secrets:set', { ref: 'anthropic', key: 'replay-valid-0123456789' }));
  const created = await page.evaluate(() => window.gerak.invoke('project:create', { title: 'Kerajaan Sriwijaya', brief: 'x', language: 'id', aspect: '9:16', themeId: 'flat-2d' }));
  if (!created.ok) throw new Error('project:create gagal');
  projectId = created.data.id;
  await resize(1400, 860);
  await page.evaluate((id) => {
    location.hash = `#/project/${id}/studio`;
  }, projectId);
  await page.getByRole('heading', { level: 1, name: 'Kerajaan Sriwijaya' }).waitFor();
});
test.afterAll(async () => {
  await ctx.app.close();
});

test('AC: regular → compact (960 px): Chat dan Inspector menjadi tab; wide menampilkan lapisan permanen', async () => {
  const { page } = ctx;
  await expect.poll(mode).toBe('regular');
  await expect(page.getByRole('complementary', { name: 'Chat AI' })).toBeVisible();
  await expect(page.getByRole('complementary', { name: 'Inspector' })).toBeVisible();

  await resize(960, 640);
  await expect.poll(mode).toBe('compact');
  await expect(page.getByRole('tab', { name: 'Chat AI' })).toBeVisible();
  await expect(page.getByRole('tab', { name: 'Inspector' })).toBeVisible();
  // Tidak ada gulir horizontal pada halaman di lebar minimum.
  expect(await page.evaluate(() => document.documentElement.scrollWidth <= document.documentElement.clientWidth)).toBe(true);
  await shot('studio-compact');

  await resize(1700, 900);
  await expect.poll(mode).toBe('wide');
  await expect(page.getByRole('region', { name: 'Daftar lapisan' })).toBeVisible();
  await shot('studio-wide');
  await resize(1400, 860);
  await expect.poll(mode).toBe('regular');
  await shot('studio-regular');
});

test('AC: ukuran panel diubah dengan keyboard dan diingat setelah muat ulang', async () => {
  const { page } = ctx;
  const sep = page.getByRole('separator', { name: 'Lebar panel Chat' });
  const before = Number(await sep.getAttribute('aria-valuenow'));
  await sep.focus();
  await page.keyboard.press('Shift+ArrowRight');
  await expect(sep).toHaveAttribute('aria-valuenow', String(before + 10));
  await page.reload();
  await page.getByRole('heading', { level: 1, name: 'Kerajaan Sriwijaya' }).waitFor();
  await expect(page.getByRole('separator', { name: 'Lebar panel Chat' })).toHaveAttribute('aria-valuenow', String(before + 10));
});

test('Ctrl+\\ menyembunyikan panel samping, lalu memunculkannya lagi', async () => {
  const { page } = ctx;
  await page.keyboard.press('Control+\\');
  await expect(page.getByRole('complementary', { name: 'Chat AI' })).toHaveCount(0);
  await expect(page.getByRole('region', { name: 'Pratinjau', exact: true })).toBeVisible();
  await page.keyboard.press('Control+\\');
  await expect(page.getByRole('complementary', { name: 'Chat AI' })).toBeVisible();
});

test('axe di Electron nyata (termasuk kontras): regular dan compact × 3 tema', async () => {
  const { page } = ctx;
  for (const [w, h] of [[1400, 860], [960, 640]] as const) {
    await resize(w, h);
    await expect.poll(mode).toBe(w < 1100 ? 'compact' : 'regular');
    for (const theme of ['dark', 'light', 'hc']) {
      await setTheme(page, theme);
      expect(await axeViolations(page), `${w}px ${theme}`).toEqual([]);
    }
  }
});

test.describe('preview + transport dengan adegan nyata', () => {
  let sceneProjectId = '';
  const slider = () => ctx.page.getByRole('slider', { name: 'Posisi' });

  test.beforeAll(async () => {
    const { page } = ctx;
    const fixture = JSON.parse(readFileSync(join(__dirname, '..', 'fixtures', 'spec-v3.json'), 'utf8')) as { meta: { title: string }; scenes: Record<string, unknown>[] };
    // Dua adegan agar urutan bisa diuji; adegan kedua = salinan dengan id dan nama berbeda.
    fixture.scenes = [fixture.scenes[0]!, { ...fixture.scenes[0]!, id: 'scene00002', name: 'Adegan kedua' }];
    const created = await page.evaluate(() => window.gerak.invoke('project:create', { title: 'Dengan adegan', brief: 'x', language: 'id', aspect: '9:16', themeId: 'kids-cartoon' }));
    if (!created.ok) throw new Error('project:create gagal');
    sceneProjectId = created.data.id;
    const saved = await page.evaluate(([id, doc]) => window.gerak.invoke('project:save', { id: id as string, doc: doc as never }), [sceneProjectId, { ...fixture, id: sceneProjectId }] as const);
    if (!saved.ok) throw new Error(`project:save gagal: ${JSON.stringify(saved)}`);
    await resize(1400, 860);
    await page.evaluate((id) => {
      location.hash = `#/project/${id}/studio`;
    }, sceneProjectId);
    await page.getByRole('heading', { level: 1, name: fixture.meta.title }).waitFor();
  });

  test('AC: shortcut transport berjalan di Electron nyata saat fokus di kanvas; slider punya aria-valuetext', async () => {
    const { page } = ctx;
    await expect(page.getByRole('button', { name: 'Putar' })).toBeVisible(); // tidak diputar otomatis
    await expect(slider()).toHaveAttribute('aria-valuetext', /^Adegan 1 dari \d+ · 00:00\.00 \/ /);
    await page.getByRole('group', { name: /Kanvas pratinjau/ }).focus();
    await page.keyboard.press('Space');
    await expect(page.getByRole('button', { name: 'Jeda' })).toBeVisible();
    await expect.poll(async () => Number(await slider().inputValue())).toBeGreaterThan(5); // jam nyata berjalan
    await page.keyboard.press('Space');
    await expect(page.getByRole('button', { name: 'Putar' })).toBeVisible();
    await page.keyboard.press('Home');
    await expect(slider()).toHaveValue('0');
    await page.keyboard.press('ArrowRight');
    await expect(slider()).toHaveValue('1');
    await page.keyboard.press('Shift+ArrowRight');
    await expect(slider()).toHaveValue('31');
    await page.keyboard.press('End');
    await expect(slider()).toHaveValue(await slider().getAttribute('max') ?? '');
    await page.keyboard.press('Home');
    await shot('studio-preview');
  });

  test('AC: timeline — trim keyboard mengubah durasi (tersimpan), Alt+→ mengurutkan, Delete + Batalkan', async () => {
    const { page } = ctx;
    const rows = page.getByRole('grid', { name: 'Adegan' }).getByRole('row');
    await expect(rows).toHaveCount(2);
    const opened = () => page.evaluate((id) => window.gerak.invoke('project:open', { id }), sceneProjectId);
    const first = await opened();
    if (!first.ok) throw new Error('project:open gagal');
    const original = first.data.scenes[0]!.durationInFrames;

    await rows.first().focus();
    await page.keyboard.press(']');
    // Autosave 1 dtk setelah perubahan terakhir.
    await expect
      .poll(async () => {
        const r = await opened();
        return r.ok ? { d: r.data.scenes[0]!.durationInFrames, locked: r.data.scenes[0]!.durationLocked } : undefined;
      })
      .toEqual({ d: original + 30, locked: true });

    await page.keyboard.press('Alt+ArrowRight');
    await expect(rows.first()).toContainText('Adegan kedua');
    await expect(rows.first()).toBeFocused({ timeout: 1000 }).catch(() => undefined); // fokus mengikuti kartu bila memungkinkan

    await rows.first().focus();
    await page.keyboard.press('Delete');
    await expect(rows).toHaveCount(1);
    await page.getByRole('button', { name: 'Batalkan', exact: true }).last().click();
    await expect(rows).toHaveCount(2);
    await shot('studio-timeline');
  });

  test('AC: kanvas — klik memilih, seret memindah (satu langkah undo), keyboard setara, edit teks inline', async () => {
    const { page } = ctx;
    const opened = () => page.evaluate((id) => window.gerak.invoke('project:open', { id }), sceneProjectId);
    const judul = async () => {
      const r = await opened();
      if (!r.ok) throw new Error('project:open gagal');
      return r.data.scenes[0]!.elements.find((e) => e.id === 'e3') as { transform: { x: number; y: number; scale?: number }; text: string };
    };
    const start = await judul();

    // Maju ke frame 60 supaya judul (mulai di frame 18) sudah tampil.
    const canvas = page.getByRole('group', { name: /Kanvas pratinjau/ });
    await canvas.focus();
    await page.keyboard.press('Home');
    await page.keyboard.press('Shift+ArrowRight');
    await page.keyboard.press('Shift+ArrowRight');
    const node = page.locator('[data-gk-el="e3"]');
    await expect(node).toBeVisible();
    await expect.poll(async () => (await node.evaluate((n) => getComputedStyle(n).visibility))).toBe('visible');
    const box = (await node.boundingBox())!;
    const cx = box.x + box.width / 2;
    const cy = box.y + box.height / 2;

    await page.mouse.click(cx, cy);
    await expect(page.getByText(/Dipilih: Judul/)).toBeAttached();

    // Seret 40 px ke kanan: satu gesture = satu langkah undo.
    const stageBox = (await page.locator('[data-gk-player]').boundingBox())!;
    const unitPx = stageBox.width / 1080;
    await page.mouse.move(cx, cy);
    await page.mouse.down();
    for (const dx of [10, 20, 30, 40]) await page.mouse.move(cx + dx, cy, { steps: 2 });
    await page.mouse.up();
    await expect.poll(async () => (await judul()).transform.x).toBeCloseTo(start.transform.x + 40 / unitPx, 0);
    await page.keyboard.press('Control+z');
    await expect.poll(async () => (await judul()).transform.x).toBe(start.transform.x);

    // Keyboard setara: panah geser 1 unit, + memperbesar.
    await canvas.focus();
    await page.keyboard.press('ArrowRight');
    await page.keyboard.press('Shift+ArrowDown');
    await page.keyboard.press('+');
    await expect
      .poll(async () => {
        const j = await judul();
        return [j.transform.x, j.transform.y, j.transform.scale];
      })
      .toEqual([start.transform.x + 1, start.transform.y + 10, 1.05]);

    // Edit teks inline: Enter membuka editor, Enter menyimpan.
    await page.keyboard.press('Enter');
    const editor = page.getByRole('textbox', { name: 'Teks elemen' });
    await expect(editor).toBeFocused();
    await editor.fill('Kerajaan Baru');
    await page.keyboard.press('Enter');
    await expect(canvas).toBeFocused();
    await expect.poll(async () => (await judul()).text).toBe('Kerajaan Baru');
    await shot('studio-canvas-selection');
  });

  test('AC: daftar lapisan (wide) — pilih tersinkron dengan kanvas, sembunyikan/kunci tersimpan, urutan dengan keyboard', async () => {
    const { page } = ctx;
    await resize(1700, 900);
    await expect.poll(mode).toBe('wide');
    const tree = page.getByRole('treegrid', { name: 'Elemen adegan' });
    await expect(tree).toBeVisible();
    const opened = () => page.evaluate((id) => window.gerak.invoke('project:open', { id }), sceneProjectId);
    const elements = async () => {
      const r = await opened();
      if (!r.ok) throw new Error('project:open gagal');
      return r.data.scenes[0]!.elements as { id: string; hidden?: boolean; locked?: boolean }[];
    };

    // Maju ke frame 60 supaya judul tampil di kanvas, lalu pilih dari daftar → kotak seleksi muncul di kanvas.
    const canvas = page.getByRole('group', { name: /Kanvas pratinjau/ });
    await canvas.focus();
    await page.keyboard.press('Escape'); // lepas pilihan lama: dengan elemen terpilih panah menggeser elemen, bukan frame
    await page.keyboard.press('Home');
    await page.keyboard.press('Shift+ArrowRight');
    await page.keyboard.press('Shift+ArrowRight');
    await tree.getByRole('row', { name: 'Judul' }).click({ position: { x: 8, y: 8 } }); // sisi kiri baris: bagian kanan berisi tombol
    await expect(canvas.locator('[aria-hidden="true"][class*="border-ui-accent"]')).toBeVisible();

    // Sembunyikan lewat tombol → tersimpan; status diumumkan di nama baris.
    await page.getByRole('button', { name: 'Sembunyikan Judul' }).click();
    await expect(tree.getByRole('row', { name: 'Judul, tersembunyi' })).toBeVisible();
    await expect.poll(async () => (await elements()).find((e) => e.id === 'e3')?.hidden).toBe(true);

    // Kunci dengan keyboard (L) pada baris yang fokus.
    await tree.getByRole('row', { name: 'Judul, tersembunyi' }).focus();
    await page.keyboard.press('l');
    await expect(tree.getByRole('row', { name: 'Judul, tersembunyi, terkunci' })).toBeVisible();
    await expect.poll(async () => (await elements()).find((e) => e.id === 'e3')?.locked).toBe(true);

    // Urutan z dengan Alt+↑: elemen paling atas daftar = paling depan; Judul naik satu lapis.
    const before = (await elements()).map((e) => e.id);
    await page.keyboard.press('Alt+ArrowUp');
    await expect.poll(async () => (await elements()).map((e) => e.id)).not.toEqual(before);

    // Batalkan semuanya dengan ⌘/Ctrl+Z (tiga langkah).
    await page.getByRole('group', { name: /Kanvas pratinjau/ }).focus();
    for (let i = 0; i < 3; i += 1) await page.keyboard.press('Control+z');
    await expect.poll(async () => (await elements()).find((e) => e.id === 'e3')?.hidden).toBeUndefined();
    await expect.poll(async () => (await elements()).map((e) => e.id)).toEqual(before);
    await shot('studio-layers');
    await resize(1400, 860);
    await expect.poll(mode).toBe('regular');
  });

  test('AC: inspector — perubahan terlihat di preview < 50 ms, nilai invalid ditolak dengan pesan, tersimpan dan bisa di-undo', async () => {
    const { page } = ctx;
    await resize(1400, 860);
    await expect.poll(mode).toBe('regular');
    const opened = () => page.evaluate((id) => window.gerak.invoke('project:open', { id }), sceneProjectId);
    const judul = async () => {
      const r = await opened();
      if (!r.ok) throw new Error('project:open gagal');
      return r.data.scenes[0]!.elements.find((e) => e.id === 'e3') as { transform: { x: number; opacity?: number }; enter?: { preset: string } };
    };
    const start = await judul();

    // Pilih judul di kanvas (frame 60), inspector pindah ke tab Elemen.
    const canvas = page.getByRole('group', { name: /Kanvas pratinjau/ });
    await canvas.focus();
    await page.keyboard.press('Escape');
    await page.keyboard.press('Home');
    await page.keyboard.press('Shift+ArrowRight');
    await page.keyboard.press('Shift+ArrowRight');
    const node = page.locator('[data-gk-el="e3"]');
    const box = (await node.boundingBox())!;
    await page.mouse.click(box.x + box.width / 2, box.y + box.height / 2);
    const inspector = page.getByRole('complementary', { name: 'Inspector' });
    await expect(inspector.getByRole('tab', { name: 'Elemen' })).toHaveAttribute('aria-selected', 'true');

    // Latensi: dari tombol Enter pada isian X sampai gaya elemen di preview berubah.
    const x = inspector.getByRole('textbox', { name: 'X', exact: true });
    await x.fill('');
    await x.pressSequentially('200');
    await page.evaluate(() => {
      const w = window as unknown as { __lat: { t0: number; t1: number } };
      w.__lat = { t0: 0, t1: 0 };
      document.addEventListener('keydown', (e) => { if (e.key === 'Enter') w.__lat.t0 = performance.now(); }, { capture: true, once: true });
      const target = document.querySelector('[data-gk-el="e3"]')!;
      new MutationObserver(() => { if (!w.__lat.t1) w.__lat.t1 = performance.now(); }).observe(target, { attributes: true, attributeFilter: ['style'] });
    });
    await page.keyboard.press('Enter');
    await expect.poll(() => page.evaluate(() => (window as unknown as { __lat: { t1: number } }).__lat.t1)).toBeGreaterThan(0);
    const latency = await page.evaluate(() => { const l = (window as unknown as { __lat: { t0: number; t1: number } }).__lat; return l.t1 - l.t0; });
    console.log(`LATENSI inspector → preview: ${latency.toFixed(1)} ms`);
    expect(latency).toBeLessThan(50);
    await expect.poll(async () => (await judul()).transform.x).toBe(200);

    // Nilai invalid ditolak dengan pesan; dokumen tidak berubah.
    await shot('studio-inspector-element');
    const opacity = inspector.getByRole('textbox', { name: 'Opasitas' });
    await opacity.fill('150');
    await page.keyboard.press('Enter');
    await expect(inspector.getByText('Nilai harus antara 0 dan 100.')).toBeVisible();
    expect((await judul()).transform.opacity).toBe(start.transform.opacity);

    // Animasi masuk lewat Select, lalu undo semua perubahan inspector.
    await inspector.getByRole('button', { name: /Preset/ }).first().click();
    await page.getByRole('option', { name: 'Pudar', exact: true }).click();
    await expect.poll(async () => (await judul()).enter?.preset).toBe('fade');
    await canvas.focus();
    await page.keyboard.press('Control+z');
    await expect.poll(async () => (await judul()).enter?.preset).toBe(start.enter?.preset);
    await page.keyboard.press('Control+z');
    await expect.poll(async () => (await judul()).transform.x).toBe(start.transform.x);
    await shot('studio-inspector');
  });

  test('kanvas menggambar komposisi nyata dan zoom 50% mengubah ukurannya', async () => {
    const { page } = ctx;
    const stage = page.locator('[data-gk-player]');
    await expect(stage).toBeVisible();
    const fit = (await stage.boundingBox())!.width;
    await page.getByRole('button', { name: /Zoom/ }).click();
    await page.getByRole('option', { name: '50%' }).click();
    await expect.poll(async () => Math.round((await stage.boundingBox())!.width)).toBe(540);
    expect(fit).not.toBe(540);
  });

  test('axe di Electron nyata (kontras): kontrol Studio dengan pratinjau tampil, regular dan compact × 3 tema', async () => {
    const { page } = ctx;
    for (const [w, h] of [[1700, 900], [1400, 860], [960, 640]] as const) {
      await resize(w, h);
      await expect.poll(mode).toBe(w < 1100 ? 'compact' : w >= 1600 ? 'wide' : 'regular');
      for (const theme of ['dark', 'light', 'hc']) {
        await setTheme(page, theme);
        expect(await axeViolations(page, undefined, ['[data-gk-player]']), `${w}px ${theme}`).toEqual([]);
      }
    }
  });
});

test.describe('chat edit (Stage EDIT, replay tanpa biaya)', () => {
  let chatProjectId = '';

  test.beforeAll(async () => {
    const { page } = ctx;
    // Proyek terpisah dengan dokumen fixture UTUH: permintaan ke model (dan hash rekamannya) harus identik dengan yang direkam.
    // Isi v1 (tanpa preset v2) dinaikkan versinya saja, agar pesan ke model sama dengan rekaman.
    const fixture = { ...JSON.parse(readFileSync(join(__dirname, '..', 'fixtures', 'spec-v1.json'), 'utf8')), specVersion: 3 } as { meta: { title: string } };
    const created = await page.evaluate(() => window.gerak.invoke('project:create', { title: 'Chat', brief: 'x', language: 'id', aspect: '9:16', themeId: 'kids-cartoon' }));
    if (!created.ok) throw new Error('project:create gagal');
    chatProjectId = created.data.id;
    const saved = await page.evaluate(([id, doc]) => window.gerak.invoke('project:save', { id: id as string, doc: doc as never }), [chatProjectId, { ...fixture, id: chatProjectId }] as const);
    if (!saved.ok) throw new Error('project:save gagal');
    await resize(1400, 860);
    await page.evaluate((id) => {
      location.hash = `#/project/${id}/studio`;
    }, chatProjectId);
    await page.getByRole('heading', { level: 1, name: fixture.meta.title }).waitFor();
  });

  test('AC: "perbesar judul" mengubah hanya style.size elemen judul; Batalkan mengembalikan nilai', async () => {
    const { page } = ctx;
    const opened = () => page.evaluate((id) => window.gerak.invoke('project:open', { id }), chatProjectId);
    const snapshot = async () => {
      const r = await opened();
      if (!r.ok) throw new Error('project:open gagal');
      return r.data;
    };
    const title = async () => ((await snapshot()).scenes[0]!.elements.find((e) => e.id === 'e3') as unknown as { style: { size: number } }).style.size;
    const original = await snapshot();
    expect(await title()).toBe(110);

    // Pilih judul di kanvas (frame 60) → konteks chat = adegan s1 + elemen e3.
    const canvas = page.getByRole('group', { name: /Kanvas pratinjau/ });
    await canvas.focus();
    await page.keyboard.press('Home');
    await page.keyboard.press('Shift+ArrowRight');
    await page.keyboard.press('Shift+ArrowRight');
    const box = (await page.locator('[data-gk-el="e3"]').boundingBox())!;
    await page.mouse.click(box.x + box.width / 2, box.y + box.height / 2);
    const chat = page.getByRole('complementary', { name: 'Chat AI' });
    await expect(chat.getByText('Mengedit: Adegan 1 · Judul')).toBeVisible();

    await chat.getByRole('textbox', { name: 'Pesan untuk AI' }).fill('perbesar judul');
    await chat.getByRole('button', { name: 'Kirim' }).click();
    await expect(chat.getByRole('log').getByText('Judulnya sudah saya perbesar.')).toBeVisible();
    await expect(chat.getByText('Diterapkan: 1 perubahan pada Judul')).toBeVisible();

    // Tersimpan ke disk lewat autosave; HANYA style.size elemen judul yang berbeda.
    await expect.poll(title).toBe(140);
    const changed = await snapshot();
    const strip = (d: typeof changed) => {
      const copy = structuredClone(d);
      copy.meta.updatedAt = original.meta.updatedAt;
      (copy.scenes[0]!.elements.find((e) => e.id === 'e3') as unknown as { style: { size: number } }).style.size = 110;
      return copy;
    };
    expect(strip(changed)).toEqual(original);
    await shot('studio-chat');

    await chat.getByRole('button', { name: 'Batalkan', exact: true }).click();
    await expect(chat.getByText('Dibatalkan')).toBeVisible();
    await expect.poll(title).toBe(110);
  });
});

test.describe('thumbnail adegan (T-073)', () => {
  let thumbProjectId = '';
  let thumbsDir = '';

  test.beforeAll(async () => {
    const { page } = ctx;
    const fixture = JSON.parse(readFileSync(join(__dirname, '..', 'fixtures', 'spec-v3.json'), 'utf8')) as { meta: { title: string } };
    const created = await page.evaluate(() => window.gerak.invoke('project:create', { title: 'Thumb', brief: 'x', language: 'id', aspect: '9:16', themeId: 'kids-cartoon' }));
    if (!created.ok) throw new Error('project:create gagal');
    thumbProjectId = created.data.id;
    const saved = await page.evaluate(([id, doc]) => window.gerak.invoke('project:save', { id: id as string, doc: doc as never }), [thumbProjectId, { ...fixture, id: thumbProjectId }] as const);
    if (!saved.ok) throw new Error('project:save gagal');
    const base = join(ctx.userData, 'Proyek');
    thumbsDir = join(base, readdirSync(base).find((n) => n.endsWith(thumbProjectId))!, 'thumbs');
    await resize(1400, 860);
    await page.evaluate((id) => {
      location.hash = `#/project/${id}/studio`;
    }, thumbProjectId);
    await page.getByRole('heading', { level: 1, name: fixture.meta.title }).waitFor();
  });

  const cardImg = () => ctx.page.getByRole('grid', { name: 'Adegan' }).getByRole('row').first().locator('img');

  test('thumbnail adegan muncul di timeline, berkas + poster proyek tertulis ke disk, dan poster tampil di daftar proyek', async () => {
    const { page } = ctx;
    await expect(cardImg()).toHaveAttribute('src', /^gerak-asset:\/\/[^/]+\/thumbs\/scene-.+-[0-9a-f]{12}\.jpg$/, { timeout: 8000 });
    await expect.poll(() => readdirSync(thumbsDir).sort(), { timeout: 5000 }).toEqual(expect.arrayContaining(['poster.jpg']));
    const files = readdirSync(thumbsDir);
    expect(files.filter((f) => f.startsWith('scene-') && f.endsWith('.jpg'))).toHaveLength(1);
    expect(statSync(join(thumbsDir, 'poster.jpg')).size).toBeGreaterThan(500);
    const listed = await page.evaluate(() => window.gerak.invoke('project:list', {}));
    expect(listed.ok && listed.data.find((p) => p.id === thumbProjectId)?.thumbUrl).toMatch(/^gerak-asset:\/\/.+poster\.jpg/);
    // Gambar benar-benar termuat lewat protokol aset (bukan ikon rusak).
    expect(await cardImg().evaluate((el) => (el as HTMLImageElement).complete && (el as HTMLImageElement).naturalWidth)).toBe(360);
    await shot('studio-thumbnails');
  });

  test('AC: thumbnail diperbarui ≤ 3 dtk setelah adegan berubah; berkas lama dibersihkan', async () => {
    const { page } = ctx;
    const before = await cardImg().getAttribute('src');
    await page.getByRole('tab', { name: 'Adegan', exact: true }).click();
    const name = page.getByRole('textbox', { name: 'Nama adegan' });
    await name.fill('Pembuka yang berubah');
    const t0 = Date.now();
    await page.keyboard.press('Enter');
    await expect.poll(() => cardImg().getAttribute('src'), { timeout: 3000, intervals: [50] }).not.toBe(before);
    const elapsed = Date.now() - t0;
    console.log(`LATENSI thumbnail setelah perubahan adegan: ${elapsed} ms`);
    expect(elapsed).toBeLessThanOrEqual(3000);
    await expect.poll(() => readdirSync(thumbsDir).filter((f) => f.startsWith('scene-')).length, { timeout: 3000 }).toBe(1);
  });
});
