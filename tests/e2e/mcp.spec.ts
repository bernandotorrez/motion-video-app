import { execFileSync, spawn } from 'node:child_process';
import { existsSync, mkdtempSync, readFileSync, readdirSync } from 'node:fs';
import { createRequire } from 'node:module';
import { tmpdir } from 'node:os';
import { join, resolve } from 'node:path';
import { expect, test } from '@playwright/test';
import { lintSceneQuality, type ProjectDocumentData } from '@gerak/scene-spec';
import { launchApp } from './helpers/launch';

/**
 * Mode `--mcp` (T-181) di Electron nyata, dengan klien MCP resmi lewat stdio. SDK dimuat dari node_modules app desktop
 * (satu-satunya tempat ia terpasang), sama seperti `electron` di helper peluncur.
 */
const appDir = resolve(__dirname, '../../apps/desktop');
const appRequire = createRequire(join(appDir, 'package.json'));
const electronPath = appRequire('electron') as string;
const { Client } = appRequire('@modelcontextprotocol/sdk/client/index.js') as { Client: new (info: { name: string; version: string }) => McpClient };
const { StdioClientTransport } = appRequire('@modelcontextprotocol/sdk/client/stdio.js') as { StdioClientTransport: new (o: Record<string, unknown>) => McpTransport };

interface McpTransport {
  pid: number | null;
  onerror?: (e: unknown) => void;
}
interface McpClient {
  connect(t: McpTransport): Promise<void>;
  listTools(): Promise<{ tools: { name: string }[] }>;
  callTool(p: { name: string; arguments?: Record<string, unknown> }, schema?: undefined, options?: { signal?: AbortSignal; timeout?: number }): Promise<{ isError?: boolean; content: { type: string; text?: string }[] }>;
  getServerVersion(): { name: string } | undefined;
  close(): Promise<void>;
}

// Muatan JSON dari server MCP sengaja tak diketik di tes (bentuknya diperiksa lewat assertion).
// eslint-disable-next-line @typescript-eslint/no-explicit-any
type Json = Record<string, any>;
const jsonOf = (r: { content: { type: string; text?: string }[] }) => JSON.parse(r.content[0]!.text!) as Json;

const alive = (pid: number) => {
  try {
    process.kill(pid, 0);
    return true;
  } catch {
    return false;
  }
};
const sleep = (ms: number) => new Promise((r) => setTimeout(r, ms));
const mcpArgs = (userData: string) => [appDir, `--user-data-dir=${userData}`, '--mcp'];

async function connect(userData: string, env: Record<string, string> = {}) {
  const transport = new StdioClientTransport({ command: electronPath, args: mcpArgs(userData), env: { ...(process.env as Record<string, string>), ...env }, stderr: 'pipe' });
  const errors: string[] = [];
  transport.onerror = (e) => errors.push(String(e));
  const client = new Client({ name: 'gerak-e2e', version: '0.0.0' });
  await client.connect(transport);
  return { client, transport, errors };
}

test('initialize berhasil dan tools/list menjawab; server menamai dirinya gerak-studio', async () => {
  const userData = mkdtempSync(join(tmpdir(), 'gerak-mcp-'));
  const { client, errors } = await connect(userData);
  try {
    expect(client.getServerVersion()?.name).toBe('gerak-studio');
    expect(Array.isArray((await client.listTools()).tools)).toBe(true);
    expect(errors).toEqual([]);
  } finally {
    await client.close();
  }
});

test('alat baca terdaftar dan gerak_guide menjawab lewat stdio (ikhtisar tema; panduan lengkap; id proyek salah → galat jelas)', async () => {
  const userData = mkdtempSync(join(tmpdir(), 'gerak-mcp-'));
  const { client } = await connect(userData);
  try {
    const names = (await client.listTools()).tools.map((t) => t.name);
    for (const n of ['gerak_guide', 'gerak_search_library', 'gerak_list_projects', 'gerak_get_project']) expect(names).toContain(n);
    const overview = await client.callTool({ name: 'gerak_guide' });
    expect(overview.content[0]?.text).toContain('kids-cartoon');
    const guide = await client.callTool({ name: 'gerak_guide', arguments: { themeId: 'cinematic-story', aspect: '9:16' } });
    expect(guide.content[0]?.text).toContain('ELEMENT CATALOG');
    const missing = await client.callTool({ name: 'gerak_get_project', arguments: { projectId: 'hantu' } });
    expect(missing.isError).toBe(true);
    expect(missing.content[0]?.text).toContain('hantu');
    const bad = await client.callTool({ name: 'gerak_get_project', arguments: {} });
    expect(bad.isError).toBe(true);
  } finally {
    await client.close();
  }
});

test('SETIAP baris stdout adalah JSON-RPC 2.0 (tidak ada log nyasar)', async () => {
  const userData = mkdtempSync(join(tmpdir(), 'gerak-mcp-'));
  const child = spawn(electronPath, mcpArgs(userData), { env: process.env, stdio: ['pipe', 'pipe', 'pipe'] });
  let out = '';
  child.stdout.on('data', (d) => (out += d));
  const send = (o: object) => child.stdin.write(`${JSON.stringify(o)}\n`);
  await sleep(3000);
  send({ jsonrpc: '2.0', id: 1, method: 'initialize', params: { protocolVersion: '2025-03-26', capabilities: {}, clientInfo: { name: 'raw', version: '0' } } });
  await sleep(600);
  send({ jsonrpc: '2.0', method: 'notifications/initialized' });
  send({ jsonrpc: '2.0', id: 2, method: 'tools/list' });
  await sleep(800);
  child.stdin.end();
  await new Promise((r) => child.once('exit', r));
  const lines = out.split('\n').filter(Boolean);
  expect(lines.length).toBeGreaterThanOrEqual(2);
  const bad = lines.filter((l) => {
    try {
      return (JSON.parse(l) as { jsonrpc?: string }).jsonrpc !== '2.0';
    } catch {
      return true;
    }
  });
  expect(bad).toEqual([]);
});

test('menutup stdin mengakhiri proses dalam ≤ 5 detik (tidak ada Electron tersisa)', async () => {
  const userData = mkdtempSync(join(tmpdir(), 'gerak-mcp-'));
  const { client, transport } = await connect(userData);
  const pid = transport.pid!;
  expect(alive(pid)).toBe(true);
  await client.close();
  const deadline = Date.now() + 5000;
  while (alive(pid) && Date.now() < deadline) await sleep(100);
  expect(alive(pid)).toBe(false);
});

test('berjalan bersamaan dengan Studio (instance GUI) yang terbuka, memakai userData yang sama', async () => {
  const gui = await launchApp({ args: ['--lang=id'] });
  try {
    const { client, errors } = await connect(gui.userData);
    try {
      expect(Array.isArray((await client.listTools()).tools)).toBe(true);
      expect(errors).toEqual([]);
    } finally {
      await client.close();
    }
    const ping = await gui.page.evaluate(() => window.gerak.invoke('app:ping', { message: 'masih hidup' }));
    expect(ping.ok).toBe(true);
  } finally {
    await gui.app.close();
  }
});

test('alat tulis lewat stdio: create_project → import_svg → write_scene tersimpan; skema salah tidak menyimpan apa pun', async () => {
  const userData = mkdtempSync(join(tmpdir(), 'gerak-mcp-'));
  const { client } = await connect(userData);
  try {
    const created = await client.callTool({ name: 'gerak_create_project', arguments: { title: 'Uji MCP', aspect: '9:16', themeId: 'cinematic-story' } });
    expect(created.isError).toBeFalsy();
    const projectId = jsonOf(created).projectId as string;

    const svg = '<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 100 100"><circle id="part-matahari" cx="50" cy="50" r="30" fill="#fa0"/></svg>';
    const imported = jsonOf(await client.callTool({ name: 'gerak_import_svg', arguments: { projectId, name: 'matahari', svg } }));
    expect(imported.assetId).toBeTruthy();
    const unsafe = await client.callTool({ name: 'gerak_import_svg', arguments: { projectId, name: 'jahat', svg: '<svg xmlns="http://www.w3.org/2000/svg"><script>alert(1)</script></svg>' } });
    // Sanitizer membuang <script>; berkas yang tersimpan tidak boleh memuatnya (ditolak total bila rusak parah).
    if (!unsafe.isError) {
      const stored = jsonOf(unsafe);
      expect(readFileSync(join(jsonOf(created).folder as string, stored.path as string), 'utf8')).not.toContain('<script');
    }

    const bad = await client.callTool({ name: 'gerak_write_scene', arguments: { projectId, storyboard: { title: 'X', narration: '', visualIntent: 'x', durationSec: 5 }, scene: { elements: 'bukan array' } } });
    expect(bad.isError).toBe(true);
    expect(jsonOf(await client.callTool({ name: 'gerak_get_project', arguments: { projectId } })).scenes ?? []).toHaveLength(0);

    const scene = {
      name: 'Matahari', recipe: 'object-spotlight', durationInFrames: 150, durationLocked: false, background: { kind: 'solid', color: '$bg' },
      ambient: [{ preset: 'particles-dust', intensity: 0.4 }, { preset: 'clouds-drift', intensity: 0.3 }],
      camera: { keyframes: [{ frame: 0, x: 0, y: 0, zoom: 1 }, { frame: 149, x: 0, y: -10, zoom: 1.05 }] },
      elements: [
        { id: 'ill', name: 'Matahari', type: 'illustration', from: 0, depth: 0.5, transform: { x: 100, y: 300, width: 400, height: 400 }, source: { assetId: imported.assetId }, enter: { preset: 'fade', duration: 20 } },
        { id: 'bg1', name: 'Latar', type: 'shape', shape: 'rect', from: 4, depth: 0.1, transform: { x: 0, y: 0, width: 200, height: 200 }, fill: '$accent', enter: { preset: 'fade', duration: 20 } },
        { id: 'bg2', name: 'Latar 2', type: 'shape', shape: 'rect', from: 10, depth: 0.2, transform: { x: 300, y: 0, width: 200, height: 200 }, fill: '$accent', enter: { preset: 'fade', duration: 20 } },
      ],
    };
    const written = await client.callTool({ name: 'gerak_write_scene', arguments: { projectId, storyboard: { title: 'Pembuka', narration: 'Matahari terbit.', visualIntent: 'Matahari terbit', durationSec: 5 }, scene } });
    expect(written.content[0]?.text, written.content[0]?.text).toContain('sceneId');
    expect(written.isError).toBeFalsy();
    const project = jsonOf(await client.callTool({ name: 'gerak_get_project', arguments: { projectId } }));
    expect(project.scenes).toHaveLength(1);
    expect(project.scenes[0]).toMatchObject({ name: 'Matahari', durationInFrames: 150 });
  } finally {
    await client.close();
  }
});

test('alat ubah lewat stdio: ganti via sceneId (id & posisi tetap), position, edit patch, urut, hapus', async () => {
  const userData = mkdtempSync(join(tmpdir(), 'gerak-mcp-'));
  const { client } = await connect(userData);
  const shape = (id: string, from: number) => ({ id, name: id, type: 'shape', shape: 'rect', from, depth: 0.2, transform: { x: 0, y: 0, width: 100, height: 100 }, fill: '$accent', enter: { preset: 'fade', duration: 20 } });
  const scene = (name: string) => ({
    name, recipe: 'object-spotlight', durationInFrames: 150, durationLocked: false, background: { kind: 'solid', color: '$bg' },
    ambient: [{ preset: 'particles-dust', intensity: 0.4 }, { preset: 'clouds-drift', intensity: 0.3 }],
    camera: { keyframes: [{ frame: 0, x: 0, y: 0, zoom: 1 }, { frame: 149, x: 0, y: -10, zoom: 1.05 }] },
    elements: [shape('b1', 4), shape('b2', 10), shape('b3', 16), shape('b4', 22)],
  });
  const sb = (title: string) => ({ title, narration: '', visualIntent: title, durationSec: 5 });
  const write = async (args: Record<string, unknown>) => {
    const r = await client.callTool({ name: 'gerak_write_scene', arguments: args });
    expect(r.isError, r.content[0]?.text).toBeFalsy();
    return jsonOf(r).sceneId as string;
  };
  try {
    const projectId = jsonOf(await client.callTool({ name: 'gerak_create_project', arguments: { title: 'Ubah', aspect: '16:9', themeId: 'cinematic-story' } })).projectId as string;
    const a = await write({ projectId, storyboard: sb('A'), scene: scene('A') });
    const b = await write({ projectId, storyboard: sb('B'), scene: scene('B') });
    const front = await write({ projectId, position: 0, storyboard: sb('Depan'), scene: scene('Depan') });
    const names = async () => (jsonOf(await client.callTool({ name: 'gerak_get_project', arguments: { projectId } })).scenes as { id: string; name: string }[]).map((s) => `${s.id}:${s.name}`);
    expect(await names()).toEqual([`${front}:Depan`, `${a}:A`, `${b}:B`]);

    expect(await write({ projectId, sceneId: a, storyboard: sb('A2'), scene: scene('A baru') })).toBe(a);
    expect(await names()).toEqual([`${front}:Depan`, `${a}:A baru`, `${b}:B`]);

    const edited = await client.callTool({ name: 'gerak_edit_scene', arguments: { projectId, sceneId: a, patch: [{ op: 'replace', path: `/scenes/@${a}/name`, valueJson: '"A sunting"' }] } });
    expect(edited.isError, edited.content[0]?.text).toBeFalsy();
    const outside = await client.callTool({ name: 'gerak_edit_scene', arguments: { projectId, sceneId: a, patch: [{ op: 'replace', path: `/scenes/@${b}/name`, valueJson: '"x"' }] } });
    expect(outside.isError).toBe(true);

    const reordered = await client.callTool({ name: 'gerak_reorder_scenes', arguments: { projectId, order: [b, front, a] } });
    expect(reordered.isError, reordered.content[0]?.text).toBeFalsy();
    expect(await names()).toEqual([`${b}:B`, `${front}:Depan`, `${a}:A sunting`]);
    expect((await client.callTool({ name: 'gerak_reorder_scenes', arguments: { projectId, order: [b, a] } })).isError).toBe(true);

    expect(jsonOf(await client.callTool({ name: 'gerak_delete_scene', arguments: { projectId, sceneId: front } }))).toEqual({ removed: front, remaining: 2 });
    expect(await names()).toEqual([`${b}:B`, `${a}:A sunting`]);
  } finally {
    await client.close();
  }
});

// ---------------------------------------------------------------- pratinjau & render (Task 7)
const haveFfmpeg = (() => {
  try {
    execFileSync('ffmpeg', ['-version'], { stdio: 'ignore' });
    execFileSync('ffprobe', ['-version'], { stdio: 'ignore' });
    return true;
  } catch {
    return false;
  }
})();
const box = (id: string, from: number) => ({ id, name: id, type: 'shape', shape: 'rect', from, depth: 0.2, transform: { x: 0, y: 0, width: 100, height: 100 }, fill: '$accent', enter: { preset: 'fade', duration: 20 } });
const boxScene = (name: string) => ({
  name, recipe: 'object-spotlight', durationInFrames: 150, durationLocked: false, background: { kind: 'solid', color: '$bg' },
  ambient: [{ preset: 'particles-dust', intensity: 0.4 }, { preset: 'clouds-drift', intensity: 0.3 }],
  camera: { keyframes: [{ frame: 0, x: 0, y: 0, zoom: 1 }, { frame: 149, x: 0, y: -10, zoom: 1.05 }] },
  elements: [box('b1', 4), box('b2', 10), box('b3', 16), box('b4', 22)],
});
const storyboardOf = (title: string, durationSec: number) => ({ title, narration: '', visualIntent: title, durationSec });
const ffmpegProcesses = (needle: string) =>
  execFileSync('ps', ['-axo', 'command'], { encoding: 'utf8' }).split('\n').filter((l) => l.includes('ffmpeg') && l.includes(needle));

test('pratinjau + render: preview_frames memberi PNG selebar 540; render draft menghasilkan MP4 h264 dengan jumlah frame = total adegan', async () => {
  test.skip(!haveFfmpeg, 'ffmpeg/ffprobe tidak ada di PATH');
  test.setTimeout(180_000);
  const userData = mkdtempSync(join(tmpdir(), 'gerak-mcp-'));
  const { client } = await connect(userData);
  try {
    const projectId = jsonOf(await client.callTool({ name: 'gerak_create_project', arguments: { title: 'Render', aspect: '9:16', themeId: 'cinematic-story' } })).projectId as string;
    const ids: string[] = [];
    for (const name of ['Satu', 'Dua']) {
      const w = await client.callTool({ name: 'gerak_write_scene', arguments: { projectId, storyboard: storyboardOf(name, 5), scene: boxScene(name) } });
      expect(w.isError, w.content[0]?.text).toBeFalsy();
      ids.push(jsonOf(w).sceneId);
    }
    const preview = await client.callTool({ name: 'gerak_preview_frames', arguments: { projectId, sceneId: ids[0] } });
    expect(preview.isError, preview.content[0]?.text).toBeFalsy();
    const images = preview.content.filter((c) => c.type === 'image') as unknown as { data: string; mimeType: string }[];
    expect(images).toHaveLength(3);
    for (const img of images) {
      const png = Buffer.from(img.data, 'base64');
      expect(img.mimeType).toBe('image/png');
      expect(png.subarray(1, 4).toString()).toBe('PNG');
      expect(png.readUInt32BE(16)).toBe(540);
    }
    const outside = await client.callTool({ name: 'gerak_preview_frames', arguments: { projectId, sceneId: ids[0], frames: [0, 9999] } });
    expect(outside.isError).toBe(true);
    expect(outside.content[0]?.text).toContain('0..149');

    const rendered = jsonOf(await client.callTool({ name: 'gerak_render', arguments: { projectId, preset: 'draft' } }));
    expect(existsSync(rendered.path)).toBe(true);
    expect(rendered.path).toContain(`${join('renders')}`);
    expect(rendered.bytes).toBeGreaterThan(10_000);
    const probe = JSON.parse(execFileSync('ffprobe', ['-v', 'error', '-count_frames', '-select_streams', 'v:0', '-show_entries', 'stream=codec_name,nb_read_frames', '-of', 'json', rendered.path], { encoding: 'utf8' })) as { streams: { codec_name: string; nb_read_frames: string }[] };
    expect(probe.streams[0]!.codec_name).toBe('h264');
    expect(Number(probe.streams[0]!.nb_read_frames)).toBe(300);
  } finally {
    await client.close();
  }
});

test('menutup stdin di tengah render membatalkannya: proses berhenti, tidak ada ffmpeg tersisa, kunci render dilepas', async () => {
  test.skip(!haveFfmpeg || process.platform === 'win32', 'butuh ffmpeg dan ps');
  test.setTimeout(240_000);
  const userData = mkdtempSync(join(tmpdir(), 'gerak-mcp-'));
  const child = spawn(electronPath, mcpArgs(userData), { env: process.env, stdio: ['pipe', 'pipe', 'pipe'] });
  let buf = '';
  let next = 1;
  const waiting = new Map<number, (m: Json) => void>();
  child.stdout.on('data', (d) => {
    buf += d;
    for (let i = buf.indexOf('\n'); i >= 0; i = buf.indexOf('\n')) {
      const line = buf.slice(0, i);
      buf = buf.slice(i + 1);
      if (line) {
        const m = JSON.parse(line) as Json;
        if (m['id'] !== undefined) waiting.get(m['id'])?.(m);
      }
    }
  });
  const request = (method: string, params: object) =>
    new Promise<Json>((resolve) => {
      const id = next++;
      waiting.set(id, resolve);
      child.stdin.write(`${JSON.stringify({ jsonrpc: '2.0', id, method, params })}\n`);
    });
  const call = async (name: string, args: object) => ((await request('tools/call', { name, arguments: args }))['result'] as { isError?: boolean; content: { text: string }[] });
  await request('initialize', { protocolVersion: '2025-03-26', capabilities: {}, clientInfo: { name: 'raw', version: '0' } });
  child.stdin.write(`${JSON.stringify({ jsonrpc: '2.0', method: 'notifications/initialized' })}\n`);
  const created = JSON.parse((await call('gerak_create_project', { title: 'Panjang', aspect: '16:9', themeId: 'cinematic-story' })).content[0]!.text) as Json;
  const projectId = created['projectId'] as string;
  const folder = created['folder'] as string;
  for (const name of ['A', 'B', 'C']) {
    const w = await call('gerak_write_scene', { projectId, storyboard: storyboardOf(name, 60), scene: boxScene(name) });
    expect(w.isError, w.content[0]?.text).toBeFalsy();
  }
  const exited = new Promise<void>((r) => child.once('exit', () => r()));
  void request('tools/call', { name: 'gerak_render', arguments: { projectId, preset: 'high' } });
  const deadline = Date.now() + 60_000;
  while (ffmpegProcesses(folder).length === 0 && Date.now() < deadline) await sleep(250);
  expect(ffmpegProcesses(folder).length, 'ffmpeg tidak pernah mulai').toBeGreaterThan(0);

  child.stdin.end();
  await Promise.race([exited, sleep(15_000).then(() => { throw new Error('proses tidak berhenti ≤ 15 dtk setelah stdin ditutup'); })]);
  const gone = Date.now() + 5000;
  while (ffmpegProcesses(folder).length > 0 && Date.now() < gone) await sleep(200);
  expect(ffmpegProcesses(folder)).toEqual([]);
  expect(existsSync(join(folder, 'renders', '.render.lock'))).toBe(false);
  expect(readdirSync(join(folder, 'renders')).filter((f) => f.endsWith('.mp4'))).toEqual([]);
});

test('render saat Studio (instance GUI) sedang mengekspor proyek yang sama → galat busy, tidak menggantung', async () => {
  test.skip(!haveFfmpeg, 'ffmpeg/ffprobe tidak ada di PATH');
  test.setTimeout(240_000);
  const gui = await launchApp({ args: ['--lang=id'] });
  const { client } = await connect(gui.userData);
  try {
    const created = jsonOf(await client.callTool({ name: 'gerak_create_project', arguments: { title: 'Bentrok', aspect: '16:9', themeId: 'cinematic-story' } }));
    const projectId = created.projectId as string;
    for (const name of ['A', 'B']) {
      const w = await client.callTool({ name: 'gerak_write_scene', arguments: { projectId, storyboard: storyboardOf(name, 60), scene: boxScene(name) } });
      expect(w.isError, w.content[0]?.text).toBeFalsy();
    }
    const started = await gui.page.evaluate((id) => window.gerak.invoke('render:start', { projectId: id, preset: 'high' }), projectId);
    expect(started.ok).toBe(true);
    if (!started.ok) return;
    const lock = join(created.folder as string, 'renders', '.render.lock');
    const deadline = Date.now() + 30_000;
    while (!existsSync(lock) && Date.now() < deadline) await sleep(100);
    expect(existsSync(lock)).toBe(true);

    const busy = await client.callTool({ name: 'gerak_render', arguments: { projectId, preset: 'draft' } });
    expect(busy.isError).toBe(true);
    expect(busy.content[0]?.text).toMatch(/already being exported/i);

    await gui.page.evaluate((jobId) => window.gerak.invoke('render:cancel', { jobId }), started.data.jobId);
    const released = Date.now() + 15_000;
    while (existsSync(lock) && Date.now() < released) await sleep(200);
    expect(existsSync(lock)).toBe(false);
  } finally {
    await client.close();
    await gui.app.close();
  }
});

// ---------------------------------------------------------------- skenario penutup spec §6 (Task 10)
const TOOLS = [
  'gerak_guide', 'gerak_search_library', 'gerak_list_projects', 'gerak_create_project', 'gerak_get_project', 'gerak_write_scene',
  'gerak_edit_scene', 'gerak_delete_scene', 'gerak_reorder_scenes', 'gerak_import_svg', 'gerak_preview_frames', 'gerak_render',
];
const codeElement = (source: string) => ({ id: 'kode', name: 'Gelombang', type: 'code', from: 0, depth: 0.2, mode: 'svg', a11yLabel: 'Gelombang biru', transform: { x: 0, y: 100, width: 600, height: 200 }, source });
const withCode = (source: string) => ({ ...boxScene('Kode'), elements: [...boxScene('Kode').elements, codeElement(source)] });

test('tools/list memuat tepat 12 alat bernama persis', async () => {
  const { client } = await connect(mkdtempSync(join(tmpdir(), 'gerak-mcp-')));
  try {
    expect((await client.listTools()).tools.map((t) => t.name).sort()).toEqual([...TOOLS].sort());
  } finally {
    await client.close();
  }
});

test('adegan "membeku" ditulis lewat MCP keluar berkoreografi: tersimpan dengan 0 peringatan quality-beats', async () => {
  const { client } = await connect(mkdtempSync(join(tmpdir(), 'gerak-mcp-')));
  try {
    const created = jsonOf(await client.callTool({ name: 'gerak_create_project', arguments: { title: 'Beku', aspect: '9:16', themeId: 'cinematic-story' } }));
    const w = await client.callTool({ name: 'gerak_write_scene', arguments: { projectId: created.projectId, storyboard: storyboardOf('Beku', 6), scene: { ...boxScene('Beku'), durationInFrames: 180 } } });
    expect(w.isError, w.content[0]?.text).toBeFalsy();
    const doc = JSON.parse(readFileSync(join(created.folder, 'project.json'), 'utf8')) as ProjectDocumentData;
    expect(doc.scenes).toHaveLength(1);
    expect(lintSceneQuality(doc).map((i) => i.rule)).not.toContain('quality-beats');
  } finally {
    await client.close();
  }
});

test('tanpa Pro: elemen code ditolak (tidak tersimpan); dengan GERAK_DEV_PRO=1 diterima, galat runtime dikembalikan; render tanpa Pro menolak proyek berisi code', async () => {
  test.setTimeout(120_000);
  const userData = mkdtempSync(join(tmpdir(), 'gerak-mcp-'));
  const good = "return '<circle cx=\"5\" cy=\"5\" r=\"4\"/>';";
  let projectId = '';
  const free = await connect(userData);
  try {
    projectId = jsonOf(await free.client.callTool({ name: 'gerak_create_project', arguments: { title: 'Kode', aspect: '9:16', themeId: 'cinematic-story' } })).projectId;
    const denied = await free.client.callTool({ name: 'gerak_write_scene', arguments: { projectId, storyboard: storyboardOf('K', 5), scene: withCode(good) } });
    expect(denied.isError).toBe(true);
    expect(denied.content[0]?.text).toMatch(/Pro/);
    expect(jsonOf(await free.client.callTool({ name: 'gerak_get_project', arguments: { projectId } })).scenes ?? []).toHaveLength(0);
  } finally {
    await free.client.close();
  }
  const pro = await connect(userData, { GERAK_DEV_PRO: '1' });
  try {
    const broken = await pro.client.callTool({ name: 'gerak_write_scene', arguments: { projectId, storyboard: storyboardOf('K', 5), scene: withCode("throw new Error('meledak');") } });
    expect(broken.isError).toBe(true);
    expect(broken.content[0]?.text).toContain('meledak');
    const accepted = await pro.client.callTool({ name: 'gerak_write_scene', arguments: { projectId, storyboard: storyboardOf('K', 5), scene: withCode(good) } });
    expect(accepted.isError, accepted.content[0]?.text).toBeFalsy();
  } finally {
    await pro.client.close();
  }
  const again = await connect(userData);
  try {
    const render = await again.client.callTool({ name: 'gerak_render', arguments: { projectId, preset: 'draft' } });
    expect(render.isError).toBe(true);
    expect(render.content[0]?.text).toMatch(/Pro|stripCode/);
  } finally {
    await again.client.close();
  }
});

test('pembatalan MCP (abort permintaan) menghentikan render: ffmpeg hilang, kunci dilepas, render berikutnya tidak busy', async () => {
  test.skip(!haveFfmpeg || process.platform === 'win32', 'butuh ffmpeg dan ps');
  test.setTimeout(240_000);
  const { client } = await connect(mkdtempSync(join(tmpdir(), 'gerak-mcp-')));
  try {
    const created = jsonOf(await client.callTool({ name: 'gerak_create_project', arguments: { title: 'Batal', aspect: '16:9', themeId: 'cinematic-story' } }));
    const projectId = created.projectId as string;
    for (const name of ['A', 'B']) {
      const w = await client.callTool({ name: 'gerak_write_scene', arguments: { projectId, storyboard: storyboardOf(name, 60), scene: boxScene(name) } });
      expect(w.isError, w.content[0]?.text).toBeFalsy();
    }
    const ac = new AbortController();
    const running = client.callTool({ name: 'gerak_render', arguments: { projectId, preset: 'high' } }, undefined, { signal: ac.signal }).catch((e: unknown) => e);
    const deadline = Date.now() + 60_000;
    while (ffmpegProcesses(created.folder).length === 0 && Date.now() < deadline) await sleep(250);
    expect(ffmpegProcesses(created.folder).length, 'ffmpeg tidak pernah mulai').toBeGreaterThan(0);
    ac.abort();
    await running;
    const gone = Date.now() + 10_000;
    while (ffmpegProcesses(created.folder).length > 0 && Date.now() < gone) await sleep(200);
    expect(ffmpegProcesses(created.folder)).toEqual([]);
    const lock = join(created.folder, 'renders', '.render.lock');
    const released = Date.now() + 10_000;
    while (existsSync(lock) && Date.now() < released) await sleep(200);
    expect(existsSync(lock)).toBe(false);
    // Render berikutnya benar-benar mulai (bukan "busy"): ffmpeg muncul lagi; lalu dibatalkan juga.
    const ac2 = new AbortController();
    const second = client.callTool({ name: 'gerak_render', arguments: { projectId, preset: 'high' } }, undefined, { signal: ac2.signal }).catch((e: unknown) => e);
    const again = Date.now() + 60_000;
    while (ffmpegProcesses(created.folder).length === 0 && Date.now() < again) await sleep(250);
    expect(ffmpegProcesses(created.folder).length, 'render kedua tidak mulai (busy?)').toBeGreaterThan(0);
    ac2.abort();
    await second;
  } finally {
    await client.close();
  }
});

test('proyek yang dibuat lewat MCP muncul di Beranda Studio setelah jendela mendapat fokus', async () => {
  const gui = await launchApp({ args: ['--lang=id'] });
  const { client } = await connect(gui.userData);
  try {
    await gui.page.getByRole('heading', { level: 1, name: 'Mau bikin video apa hari ini?' }).waitFor();
    await sleep(2300); // jeda minimal pindai ulang dihitung sejak Beranda dibuka
    jsonOf(await client.callTool({ name: 'gerak_create_project', arguments: { title: 'Dari Claude Code', aspect: '9:16', themeId: 'cinematic-story' } }));
    await gui.page.evaluate(() => window.dispatchEvent(new Event('focus')));
    await expect(gui.page.getByText('Dari Claude Code')).toBeVisible({ timeout: 10_000 });
  } finally {
    await client.close();
    await gui.app.close();
  }
});
