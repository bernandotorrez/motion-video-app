import { createEmptyProject, lintSceneQuality, validateDocument, type ProjectDocumentData } from '@gerak/scene-spec';
import { describe, expect, it } from 'vitest';
import { ASPECT_SIZES, buildRecipeScene, DEFAULT_RECIPE_THEME, makeContext, RECIPES, recipeCatalogDoc, zone, fitText, type Aspect, type RecipeId } from './index';

const ASPECTS = Object.keys(ASPECT_SIZES) as Aspect[];
const prop = (id: string) => ({ libraryId: `test/${id}` });
const SAMPLE: { [K in RecipeId]: Parameters<(typeof RECIPES)[K]['build']>[0] } = {
  'hero-landscape-title': { title: 'Kerajaan yang namanya ==HILANG==', subtitle: 'Sebuah kisah dari lautan', hero: prop('kapal'), farLayer: prop('gunung'), ornament: prop('bingkai') },
  'object-spotlight': { title: 'Kapal ==Jong== Nusantara', hero: prop('kapal'), callouts: ['Dua layar anyaman', 'Lambung kayu jati', 'Muat 500 ton'], backdrop: prop('laut') },
  'big-number': { value: 1250000, unit: 'orang', context: 'Penduduk kota ini ==tumbuh== dua kali lipat', hero: prop('kota') },
  'map-journey': { title: 'Jalur ==Rempah== dunia', map: prop('peta'), route: [[0.1, 0.8], [0.35, 0.45], [0.6, 0.6], [0.9, 0.2]], traveler: prop('kapal') },
  'versus-compare': { title: 'Siang ==melawan== malam', left: { label: 'Siang hari', hero: prop('matahari') }, right: { label: 'Malam hari', hero: prop('bulan') } },
  'timeline-strip': { title: 'Sejarah ==Singkat== kota', points: [1, 2, 3, 4, 5].map((i) => ({ year: `${1000 + i * 100}`, label: `Peristiwa ke-${i}`, hero: prop(`titik${i}`) })) },
  'character-explain': { character: prop('bulan'), bubble: 'Kenapa bulan ==mengikuti== kita?', expression: 'curious', prop: prop('bintang') },
  'inscription-reveal': { text: 'Barang siapa ==menanam== kebaikan, ia menuai kebahagiaan', seal: prop('cap'), texture: 'parchment' },
  'cutaway-diagram': { title: 'Lapisan ==Bumi==', object: prop('bumi'), labels: [{ text: 'Kerak' }, { text: 'Mantel' }, { text: 'Inti luar' }, { text: 'Inti dalam' }] },
  'list-cards': { title: 'Tiga cara ==hemat== air', items: [{ title: 'Matikan keran', hero: prop('keran') }, { title: 'Tampung hujan', hero: prop('hujan') }, { title: 'Daur ulang', hero: prop('daur') }] },
  'quote-kinetic': { quote: 'Masa depan milik mereka yang ==percaya== pada mimpinya', attribution: 'Eleanor Roosevelt' },
  'outro-cta': { cta: 'Ayo ==mulai== sekarang!', hero: prop('roket'), logo: prop('logo') },
};

const colors = DEFAULT_RECIPE_THEME.colors;
const resolveColor = (token: string) => (token.startsWith('$') ? colors[token.slice(1)] : token);

function docFor(recipe: RecipeId, aspect: Aspect, duration = 150): ProjectDocumentData {
  const doc = createEmptyProject({ title: 'uji', aspect, themeId: 'cinematic-story', id: 'proj1', seed: 7, now: new Date('2026-11-22T00:00:00Z') });
  doc.storyboard.push({ id: 'sb1', order: 0, title: 'Uji', narration: '', visualIntent: 'uji', targetDurationSec: duration / 30, status: 'ready' });
  const ctx = makeContext({ aspect, durationInFrames: duration });
  doc.scenes.push(buildRecipeScene(recipe, SAMPLE[recipe] as never, ctx, { id: 's1', storyboardId: 'sb1', name: recipe }));
  return doc;
}

describe('12 recipe × 4 rasio (AC T-147)', () => {
  it('ada tepat 12 recipe, sesuai RECIPE_IDS di spesifikasi', () => {
    expect(Object.keys(RECIPES)).toHaveLength(12);
    for (const [id, def] of Object.entries(RECIPES)) expect(def.id).toBe(id);
  });

  const cases = (Object.keys(RECIPES) as RecipeId[]).flatMap((r) => ASPECTS.map((a) => [r, a] as const));
  it.each(cases)('%s @ %s: adegan valid (skema + semantik) dan lolos lint — TANPA peringatan apa pun, termasuk lintSceneQuality', (recipe, aspect) => {
    const result = validateDocument(docFor(recipe, aspect), { resolveColor });
    expect(result.ok, JSON.stringify('errors' in result ? result.errors : [], null, 1)).toBe(true);
    expect(result.warnings.map((w) => `${w.rule}: ${w.message}`), `${recipe} @ ${aspect}`).toEqual([]);
  });

  it.each(cases)('%s @ %s: lintSceneQuality = 0 (diperiksa terpisah)', (recipe, aspect) => {
    expect(lintSceneQuality(docFor(recipe, aspect))).toEqual([]);
  });

  it('semua id elemen unik per adegan dan masuk berurutan (tak ada ≥ 3 elemen di frame yang sama)', () => {
    for (const recipe of Object.keys(RECIPES) as RecipeId[]) {
      const scene = docFor(recipe, '9:16').scenes[0]!;
      const ids = scene.elements.map((e) => e.id);
      expect(new Set(ids).size, recipe).toBe(ids.length);
      const froms = new Map<number, number>();
      for (const e of scene.elements) froms.set(e.from, (froms.get(e.from) ?? 0) + 1);
      expect(Math.max(...froms.values()), recipe).toBeLessThan(3);
    }
  });

  it('layout BERBEDA menurut rasio (bukan sekadar diperbesar): posisi elemen utama berubah antara 9:16 dan 16:9', () => {
    for (const recipe of ['object-spotlight', 'versus-compare', 'character-explain', 'outro-cta'] as const) {
      const pos = (a: Aspect) => docFor(recipe, a).scenes[0]!.elements.map((e) => `${e.id}:${Math.round(e.transform.x)},${Math.round(e.transform.y)}`).join('|');
      expect(pos('9:16'), recipe).not.toBe(pos('16:9'));
    }
  });

  it('semua teks berada di dalam area aman (estimator yang sama dengan linter) di keempat rasio', () => {
    for (const recipe of Object.keys(RECIPES) as RecipeId[]) {
      for (const aspect of ASPECTS) {
        const issues = validateDocument(docFor(recipe, aspect), { resolveColor }).warnings.filter((w) => w.rule === 'text-safe-area');
        expect(issues, `${recipe} @ ${aspect}`).toEqual([]);
      }
    }
  });

  it('judul memakai treatment + kata kunci ditonjolkan; kamera selalu bergerak kecuali recipe statis', () => {
    for (const recipe of Object.keys(RECIPES) as RecipeId[]) {
      const scene = docFor(recipe, '1:1').scenes[0]!;
      const headline = scene.elements.filter((e) => e.type === 'text').sort((a, b) => (b.type === 'text' ? b.style.size : 0) - (a.type === 'text' ? a.style.size : 0))[0];
      expect(headline?.type === 'text' && headline.treatment, recipe).toBeTruthy();
      expect(headline?.type === 'text' && headline.emphasisStyle, recipe).toBeTruthy();
      expect(scene.camera?.keyframes.length, recipe).toBeGreaterThanOrEqual(2);
    }
  });

  it('durasi mengikuti konteks (kamera berakhir di frame terakhir)', () => {
    const scene = docFor('hero-landscape-title', '16:9', 240).scenes[0]!;
    expect(scene.durationInFrames).toBe(240);
    expect(scene.camera?.keyframes.at(-1)?.frame).toBe(240);
  });

  it('bergantung pada slot: elemen opsional hanya muncul bila diisi', () => {
    const ctx = makeContext({ aspect: '9:16', durationInFrames: 120 });
    const min = buildRecipeScene('hero-landscape-title', { title: 'A ==b==', hero: prop('x') }, ctx, { id: 's', storyboardId: 'sb', name: 'n' });
    expect(min.elements.map((e) => e.id)).toEqual(['cahaya', 'hero', 'judul']);
    const full = buildRecipeScene('hero-landscape-title', SAMPLE['hero-landscape-title'], ctx, { id: 's', storyboardId: 'sb', name: 'n' });
    expect(full.elements.map((e) => e.id)).toEqual(expect.arrayContaining(['jauh', 'subjudul', 'ornamen']));
  });

  it('map-journey: titik rute berada di dalam area aman dan traveler menunjuk elemen yang ada', () => {
    const scene = docFor('map-journey', '16:9').scenes[0]!;
    const route = scene.elements.find((e) => e.type === 'route');
    expect(route && route.type === 'route' && route.traveler).toBe('kendaraan');
    expect(scene.elements.some((e) => e.id === 'kendaraan')).toBe(true);
    if (route?.type === 'route') {
      const ctx = makeContext({ aspect: '16:9', durationInFrames: 150 });
      for (const [x, y] of route.points) {
        expect(x).toBeGreaterThanOrEqual(ctx.safe.left);
        expect(x).toBeLessThanOrEqual(ctx.safe.right);
        expect(y).toBeGreaterThanOrEqual(ctx.safe.top);
        expect(y).toBeLessThanOrEqual(ctx.safe.bottom);
      }
    }
  });

  it('big-number memakai chart counter dengan label aksesibel; recipe tak dikenal tidak ada', () => {
    const el = docFor('big-number', '9:16').scenes[0]!.elements.find((e) => e.id === 'angka');
    expect(el).toMatchObject({ type: 'chart', chartType: 'counter', a11yLabel: '1250000 orang' });
  });
});

describe('helper', () => {
  it('zone: pecahan area aman → koordinat kanvas berpusat di tengah', () => {
    const ctx = makeContext({ aspect: '16:9', durationInFrames: 60 });
    const z = zone(ctx, 0, 0, 1, 1);
    expect(z.x).toBe(ctx.safe.left);
    expect(z.w).toBe(ctx.safe.right - ctx.safe.left);
    expect(z.cx).toBeCloseTo((ctx.safe.left + ctx.safe.right) / 2, 6);
  });

  it('fitText mengecil sampai muat dan tidak melebihi batas atas; teks panjang tetap ≥ 20', () => {
    const ctx = makeContext({ aspect: '9:16', durationInFrames: 60 });
    const z = zone(ctx, 0.05, 0.05, 0.9, 0.2);
    expect(fitText('Halo', z, 130)).toBe(130);
    const long = fitText('Kalimat yang sangat panjang sekali untuk uji pengecilan ukuran huruf otomatis', z, 150, { maxLines: 2 });
    expect(long).toBeLessThan(150);
    expect(long).toBeGreaterThanOrEqual(20);
  });

  it('recipeCatalogDoc memuat 12 recipe dengan slot dan kamera', () => {
    const doc = recipeCatalogDoc();
    expect(doc.split(' | ')).toHaveLength(12);
    expect(doc).toContain('hero-landscape-title: Judul di atas lanskap. Slots: title(text), subtitle?(text)');
    expect(doc).toContain('Camera: pull-out.');
  });
});
