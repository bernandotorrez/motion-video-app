import { join } from 'node:path';

export type HtmlEntry = 'renderer' | 'render-runtime';

/** URL dev server (mode `dev`) atau path file hasil build (mode produksi) untuk satu entry HTML. */
export function entryTarget(entry: HtmlEntry): { url: string } | { file: string } {
  const devUrl = process.env['ELECTRON_RENDERER_URL'];
  if (devUrl) return { url: `${devUrl}/${entry}/index.html` };
  return { file: join(__dirname, `../renderer/${entry}/index.html`) };
}
