import { installSvgHooks, sanitizeSvgWith, type DomPurifyLike } from '../../shared/svgSanitize';

let purify: DomPurifyLike | undefined;

/** jsdom berat (±100 ms + memori): dimuat malas, hanya saat SVG pertama diimpor. */
async function getPurify(): Promise<DomPurifyLike> {
  if (purify) return purify;
  const [{ JSDOM }, { default: createDOMPurify }] = await Promise.all([import('jsdom'), import('dompurify')]);
  const window = new JSDOM('').window;
  const instance = createDOMPurify(window as unknown as Parameters<typeof createDOMPurify>[0]);
  installSvgHooks(instance as unknown as DomPurifyLike);
  purify = instance as unknown as DomPurifyLike;
  return purify;
}

export async function sanitizeSvgInMain(markup: string): Promise<string> {
  return sanitizeSvgWith(await getPurify(), markup);
}
