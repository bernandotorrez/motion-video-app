import type { Page } from '@playwright/test';

const WCAG_TAGS = ['wcag2a', 'wcag2aa', 'wcag21a', 'wcag21aa', 'wcag22aa'];

interface AxeNode {
  target: string[];
  html?: string;
  any?: { data?: unknown }[];
}
interface AxeViolation {
  id: string;
  nodes: AxeNode[];
}

/**
 * axe-core langsung di halaman Electron. `@axe-core/playwright` tidak bisa dipakai di Electron karena `analyze()` membuka
 * halaman baru (`Target.createTarget` tidak didukung); sumber axe disuntik ke halaman yang sama.
 */
export async function axeViolations(page: Page, tags: string[] = WCAG_TAGS, exclude: string[] = []): Promise<string[]> {
  // Berkas uji dikompilasi ke CJS oleh Playwright: `require` tersedia, `import.meta` tidak.
  // eslint-disable-next-line @typescript-eslint/no-require-imports
  const axe = require('axe-core') as { source: string };
  await page.evaluate(axe.source);
  const violations = await page.evaluate(
    async ({ runTags, skip }) => {
      const w = window as unknown as { axe: { run: (ctx: object, opts: object) => Promise<{ violations: AxeViolation[] }> } };
      // `skip`: isi video buatan pengguna (bukan UI) tidak dinilai kontrasnya; kontrol di sekitarnya tetap diperiksa.
      const context = skip.length > 0 ? { include: [['html']], exclude: skip.map((s) => [s]) } : document;
      return (await w.axe.run(context, { runOnly: { type: 'tag', values: runTags } })).violations;
    },
    { runTags: tags, skip: exclude },
  );
  // Sertakan potongan HTML dan data kontras agar galat langsung bisa ditelusuri.
  return violations.map((v) => `${v.id}: ${v.nodes.map((n) => `${n.target.join(' ')} ${(n.html ?? '').slice(0, 110)} ${JSON.stringify(n.any?.[0]?.data ?? '').slice(0, 160)}`).join(' | ')}`);
}

/**
 * Mengganti tema lalu menunggu semua transisi/animasi CSS selesai: tanpa ini axe kadang mengambil sampel warna di tengah
 * transisi 150 ms (kontras palsu rendah) dan tes menjadi kedap-kedip.
 */
export async function setTheme(page: Page, theme: string): Promise<void> {
  await page.evaluate(async (t) => {
    document.documentElement.dataset['theme'] = t;
    await Promise.all(document.getAnimations().map((a) => a.finished.catch(() => undefined)));
    await new Promise((r) => requestAnimationFrame(() => requestAnimationFrame(r)));
  }, theme);
}
