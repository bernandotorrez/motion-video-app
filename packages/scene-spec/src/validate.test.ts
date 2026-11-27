import { readFileSync } from 'node:fs';
import { describe, expect, it } from 'vitest';
import { formatIssuesForLLM, resolveIdPath, toIdPath, validateDocument, type ValidationContext } from './index';

type Doc = Record<string, any>; // eslint-disable-line @typescript-eslint/no-explicit-any -- fixture JSON dimutasi dinamis di tes
const load = (name: string): Doc =>
  JSON.parse(readFileSync(new URL(`../../../tests/fixtures/${name}`, import.meta.url), 'utf8'));
const kids = () => load('spec-v3.json');
const cine = () => load('spec-v3-cinematic.json');

const run = (doc: Doc, ctx?: ValidationContext) => validateDocument(doc, ctx);
const ruleIds = (r: ReturnType<typeof run>) => [
  ...(r.ok ? [] : r.errors.map((e) => e.rule)),
  ...r.warnings.map((w) => w.rule),
];
const has = (doc: Doc, rule: string, ctx?: ValidationContext) => ruleIds(run(doc, ctx)).includes(rule);

describe('fixture valid', () => {
  it('sinematik (adegan emas): lolos tanpa error dan tanpa peringatan APA PUN, termasuk kualitas', () => {
    const r = run(cine());
    expect(r.ok).toBe(true);
    expect(r.warnings).toEqual([]);
  });

  it('kids (contoh minimal dari dokumentasi): tanpa error dan tanpa peringatan teknis; peringatan kualitas wajar muncul', () => {
    const r = run(kids());
    expect(r.ok).toBe(true);
    expect(r.warnings.filter((w) => !w.rule.startsWith('quality-'))).toEqual([]);
    expect(r.warnings.some((w) => w.rule.startsWith('quality-'))).toBe(true);
  });
});

describe('aturan semantik (error): kasus negatif dan positif', () => {
  it('id-unique: adegan, elemen, dan storyboard ganda', () => {
    const d = kids();
    d['scenes'][0].elements[1].id = 'e1';
    expect(has(d, 'id-unique')).toBe(true);
    const d2 = kids();
    d2['storyboard'].push({ ...d2['storyboard'][0] });
    expect(has(d2, 'id-unique')).toBe(true);
    const d3 = kids();
    d3['scenes'].push({ ...d3['scenes'][0] });
    expect(has(d3, 'id-unique')).toBe(true);
    expect(has(kids(), 'id-unique')).toBe(false);
  });

  it('id elemen boleh sama antar adegan yang berbeda', () => {
    const d = kids();
    const second = structuredClone(d['scenes'][0]);
    second.id = 's2';
    d['scenes'].push(second);
    expect(has(d, 'id-unique')).toBe(false);
  });

  it('ref-storyboard dan ref-scene', () => {
    const d = kids();
    d['scenes'][0].storyboardId = 'hilang';
    expect(has(d, 'ref-storyboard')).toBe(true);
    const d2 = kids();
    d2['audio'].voiceover[0].sceneId = 'hilang';
    expect(has(d2, 'ref-scene')).toBe(true);
    expect(has(kids(), 'ref-storyboard') || has(kids(), 'ref-scene')).toBe(false);
  });

  it('ref-element: ambient.target, attachTo wajah, traveler rute, matchElement', () => {
    const d = cine();
    d['scenes'][0].ambient[3].target = 'tidak-ada';
    expect(has(d, 'ref-element')).toBe(true);

    const face = cine();
    face['scenes'][0].elements.push({ id: 'f1', type: 'face', name: 'Wajah', from: 0, transform: { x: 0, y: 0 }, attachTo: 'moon', anchor: [0.5, 0.5], expression: 'happy' });
    expect(has(face, 'ref-element')).toBe(false);
    face['scenes'][0].elements.at(-1).attachTo = 'tidak-ada';
    expect(has(face, 'ref-element')).toBe(true);

    const route = cine();
    route['scenes'][0].elements.push({ id: 'r1', type: 'route', name: 'Rute', from: 0, transform: { x: 0, y: 0 }, points: [[0, 0], [100, 100]], style: 'dashed', traveler: 'ship' });
    expect(has(route, 'ref-element')).toBe(false);
    route['scenes'][0].elements.at(-1).traveler = 'hantu';
    expect(has(route, 'ref-element')).toBe(true);

    const match = cine();
    match['scenes'][0].transitionIn = { type: 'match-cut', duration: 10, matchElement: 'hantu' };
    expect(has(match, 'ref-element')).toBe(true);
  });

  it('ref-asset: image, latar gambar, ilustrasi dari aset; id berisi / dianggap pustaka', () => {
    const img = kids();
    img['scenes'][0].elements.push({ id: 'i1', type: 'image', name: 'Foto', from: 0, transform: { x: 0, y: 0 }, assetId: 'foto1', fit: 'cover' });
    expect(has(img, 'ref-asset')).toBe(true);
    img['assets'].push({ id: 'foto1', kind: 'image', path: 'assets/foto1.png', sha256: 'a'.repeat(64), bytes: 10 });
    expect(has(img, 'ref-asset')).toBe(false);

    const bg = kids();
    bg['scenes'][0].background = { kind: 'image', assetId: 'tidak-ada' };
    expect(has(bg, 'ref-asset')).toBe(true);

    const ill = kids();
    ill['scenes'][0].elements.push({ id: 'il', type: 'illustration', name: 'Gambar', from: 0, transform: { x: 0, y: 0 }, source: { assetId: 'tidak-ada' } });
    expect(has(ill, 'ref-asset')).toBe(true);

    expect(has(kids(), 'ref-asset')).toBe(false); // svg assetId "kids/ship" = id pustaka
  });

  it('duration-total: lebih dari 600 detik ditolak', () => {
    const d = kids();
    d['scenes'][0].durationInFrames = 30 * 601;
    expect(has(d, 'duration-total')).toBe(true);
    d['scenes'][0].durationInFrames = 30 * 600;
    expect(has(d, 'duration-total')).toBe(false);
  });

  it('bezier-range: x di luar 0..1 ditolak, y boleh di luar', () => {
    const d = kids();
    d['scenes'][0].elements[1].enter.easing = 'cubic-bezier(1.5, 0, 0.2, 1)';
    expect(has(d, 'bezier-range')).toBe(true);
    d['scenes'][0].elements[1].enter.easing = 'cubic-bezier(0.34, 1.56, 0.64, 1)';
    expect(has(d, 'bezier-range')).toBe(false);
  });

  it('keyframe-order: harus naik; keyframe-range: melewati adegan hanya peringatan', () => {
    const d = kids();
    d['scenes'][0].elements[2].keyframes = { opacity: [{ frame: 10, value: 0 }, { frame: 5, value: 1 }] };
    expect(has(d, 'keyframe-order')).toBe(true);
    d['scenes'][0].elements[2].keyframes = { opacity: [{ frame: 5, value: 0 }, { frame: 999, value: 1 }] };
    const r = run(d);
    expect(r.ok).toBe(true);
    expect(r.warnings.map((w) => w.rule)).toContain('keyframe-range');
    expect(r.warnings.find((w) => w.rule === 'keyframe-range')?.fix).toMatchObject({ op: 'replace', value: 165 });
  });

  it('model3d-needs-stage: butuh stage3d di adegan', () => {
    const d = kids();
    d['scenes'][0].elements.push({ id: 'm', type: 'model3d', name: 'Kubus', from: 0, transform: { x: 0, y: 0 }, primitive: 'cube', material: 'toon' });
    expect(has(d, 'model3d-needs-stage')).toBe(true);
    d['scenes'][0].stage3d = { camera: { type: 'orthographic', position: [0, 0, 10], lookAt: [0, 0, 0] }, lights: 'flat' };
    expect(has(d, 'model3d-needs-stage')).toBe(false);
  });

  it('svg-unsafe dan svg-size', () => {
    const mk = (markup: string) => {
      const d = kids();
      const svg = d['scenes'][0].elements[1];
      delete svg.assetId;
      svg.markup = markup;
      return d;
    };
    for (const bad of ['<svg><script>alert(1)</script></svg>', '<svg onload="x()"/>', '<svg><foreignObject/></svg>', '<svg><image href="https://jahat.com/a.png"/></svg>', '<svg><a xlink:href="javascript:alert(1)"/></svg>']) {
      expect(has(mk(bad), 'svg-unsafe'), bad).toBe(true);
    }
    expect(has(mk('<svg viewBox="0 0 10 10"><circle cx="5" cy="5" r="4"/></svg>'), 'svg-unsafe')).toBe(false);
    expect(has(mk('<svg>' + 'é'.repeat(5000) + '</svg>'), 'svg-size')).toBe(true); // 5000 karakter, > 8 KB dalam byte
  });

  it('icon-unknown dan library-unknown hanya diperiksa bila konteks menyediakan indeks', () => {
    const d = cine();
    d['scenes'][0].elements.push({ id: 'ic', type: 'icon', name: 'Ikon', from: 0, transform: { x: 0, y: 0 }, set: 'phosphor', iconName: 'roket-ngawur' });
    expect(has(d, 'icon-unknown')).toBe(false); // tanpa konteks → dilewati
    expect(has(d, 'icon-unknown', { icons: new Set(['phosphor/rocket']) })).toBe(true);
    expect(has(cine(), 'library-unknown', { libraryIds: { illustration: new Set(['cine/moon-glow', 'cine/jong-ship']), ornament: new Set(['cine/deco-frame', 'cine/crown']) } })).toBe(false);
    const r = run(cine(), { libraryIds: { illustration: new Set(['cine/moon-glow']) } });
    expect(r.ok).toBe(false);
    expect(!r.ok && r.errors.find((e) => e.rule === 'library-unknown')?.allowed).toEqual(['cine/moon-glow']);
  });
});

describe('lint (peringatan)', () => {
  it('element-count: lebih dari 40 elemen', () => {
    const d = cine();
    const one = d['scenes'][0].elements[0];
    for (let i = 0; i < 42; i++) d['scenes'][0].elements.push({ ...one, id: `x${i}` });
    expect(has(d, 'element-count')).toBe(true);
    expect(has(cine(), 'element-count')).toBe(false);
  });

  it('element-timing: melewati adegan → peringatan + usulan clamp; mulai setelah adegan → tidak pernah tampil', () => {
    const d = cine();
    d['scenes'][0].elements[1].duration = 500;
    const r = run(d);
    const w = r.warnings.find((x) => x.rule === 'element-timing')!;
    expect(w.fix).toEqual({ op: 'replace', path: '/scenes/0/elements/1/duration', value: 157 }); // 165 - from(8)
    expect(w.idPath).toBe('/scenes/@s1/elements/@ship/duration');
    const d2 = cine();
    d2['scenes'][0].elements[1].from = 165;
    expect(run(d2).warnings.find((x) => x.rule === 'element-timing')?.message).toMatch(/tidak akan pernah tampil/);
  });

  it('flash-rate: preset shake cepat dan opacity berkedip; yang lambat lolos', () => {
    const fast = cine();
    fast['scenes'][0].elements[1].emphasis = [{ preset: 'shake', duration: 20, params: { frequency: 5 } }];
    expect(has(fast, 'flash-rate')).toBe(true);
    fast['scenes'][0].elements[1].emphasis = [{ preset: 'shake', duration: 20, params: { frequency: 2 } }];
    expect(has(fast, 'flash-rate')).toBe(false);

    const blink = cine();
    blink['scenes'][0].elements[1].keyframes = { opacity: [0, 3, 6, 9, 12, 15, 18, 21].map((frame, i) => ({ frame, value: i % 2 })) };
    expect(has(blink, 'flash-rate')).toBe(true);
    blink['scenes'][0].elements[1].keyframes = { opacity: [0, 30, 60, 90].map((frame, i) => ({ frame, value: i % 2 })) };
    expect(has(blink, 'flash-rate')).toBe(false);
  });

  it('text-safe-area: teks yang keluar area aman (termasuk 15% bawah di 9:16)', () => {
    const right = cine();
    right['scenes'][0].elements[4].transform.x = 400;
    expect(has(right, 'text-safe-area')).toBe(true);

    const bottom = cine(); // 9:16: y positif besar masuk zona cadangan UI platform
    bottom['scenes'][0].elements[4].transform.y = 700;
    expect(has(bottom, 'text-safe-area')).toBe(true);
    bottom['scenes'][0].elements[4].transform.y = 500;
    expect(has(bottom, 'text-safe-area')).toBe(false);

    const wide = cine(); // 16:9: bawah hanya 5%, jadi y=700 di 16:9 masih di luar (tinggi kanvas 1000)
    wide['settings'].aspect = '16:9'; wide['settings'].width = 1920; wide['settings'].height = 1080;
    wide['scenes'][0].elements[4].transform = { x: 0, y: 200, width: 800 };
    expect(has(wide, 'text-safe-area')).toBe(false);
  });

  it('text-contrast: terlalu rendah → peringatan + saran warna; stroke/outline dan kontras cukup lolos', () => {
    const low = cine();
    low['scenes'][0].elements[4].style.color = '#101030';
    const r = run(low);
    const w = r.warnings.find((x) => x.rule === 'text-contrast')!;
    expect(w.fix).toMatchObject({ op: 'replace', path: '/scenes/0/elements/4/style/color', value: '#FFFFFF' });
    expect(w.message).toMatch(/Kontras teks/);

    const outlined = cine();
    outlined['scenes'][0].elements[4].style.color = '#101030';
    outlined['scenes'][0].elements[4].style.stroke = { color: '#FFFFFF', width: 8 };
    expect(has(outlined, 'text-contrast')).toBe(false);
  });

  it('text-contrast: token tema hanya diperiksa bila resolver tersedia', () => {
    const d = cine();
    d['scenes'][0].elements[4].style.color = '$ink';
    expect(has(d, 'text-contrast')).toBe(false);
    expect(has(d, 'text-contrast', { resolveColor: () => '#101030' })).toBe(true);
    expect(has(d, 'text-contrast', { resolveColor: () => '#FFFFFF' })).toBe(false);
  });

  it('teks besar butuh ambang 3:1 (bukan 4.5:1)', () => {
    const d = cine();
    // #A0A0C0: kontras terburuk 3.81:1 terhadap gradien → lolos untuk teks besar (≥ 3), gagal untuk teks kecil (< 4.5)
    d['scenes'][0].elements[4].style.color = '#A0A0C0';
    d['scenes'][0].elements[4].style.size = 78;
    const big = has(d, 'text-contrast');
    d['scenes'][0].elements[4].style.size = 40;
    const small = has(d, 'text-contrast');
    expect(small && !big).toBe(true);
  });
});

describe('error schema → Issue ramah LLM', () => {
  it('menyertakan path indeks, path ID, dan nilai yang diizinkan', () => {
    const d = cine();
    d['scenes'][0].elements[1].enter.preset = 'meledak';
    const r = run(d);
    expect(r.ok).toBe(false);
    const issue = !r.ok ? r.errors[0]! : undefined;
    expect(issue).toMatchObject({ path: '/scenes/0/elements/1/enter/preset', idPath: '/scenes/@s1/elements/@ship/enter/preset' });
    expect(issue?.allowed).toContain('fade');
    expect(formatIssuesForLLM(r.ok ? [] : r.errors)).toMatch(/\/scenes\/@s1\/elements\/@ship\/enter\/preset/);
  });

  it('tipe elemen salah menampilkan daftar tipe yang valid', () => {
    const d = cine();
    d['scenes'][0].elements[0].type = 'hologram';
    const r = run(d);
    expect(!r.ok && r.errors[0]!.allowed).toEqual(expect.arrayContaining(['text', 'illustration', 'group']));
  });

  it('properti liar dilaporkan dengan nama propertinya', () => {
    const d = cine();
    d['scenes'][0].elements[4].warna = 'merah';
    const r = run(d);
    expect(!r.ok && r.errors[0]!.message).toContain('warna');
  });
});

describe('path berbasis ID', () => {
  const d = cine();
  it('toIdPath dan resolveIdPath saling membalik', () => {
    const idp = toIdPath(d, '/scenes/0/elements/4/style/size');
    expect(idp).toBe('/scenes/@s1/elements/@title/style/size');
    expect(resolveIdPath(d, idp)).toEqual({ ok: true, pointer: '/scenes/0/elements/4/style/size' });
  });
  it('ID yang tidak ada ditolak, bukan ditebak', () => {
    expect(resolveIdPath(d, '/scenes/@s1/elements/@tidak-ada/x')).toEqual({ ok: false, error: 'ID tidak ditemukan: tidak-ada' });
    expect(resolveIdPath(d, '/meta/@x')).toMatchObject({ ok: false });
  });
  it('path indeks biasa dan "-" (append) dibiarkan', () => {
    expect(resolveIdPath(d, '/scenes/@s1/elements/-')).toEqual({ ok: true, pointer: '/scenes/0/elements/-' });
    expect(resolveIdPath(d, '/scenes/0/name')).toEqual({ ok: true, pointer: '/scenes/0/name' });
  });
});
