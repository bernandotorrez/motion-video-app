import { createLibraryIndex, libraryCandidateLines, searchIcons, themeLibraryItemsFor, type LibraryItem } from '@gerak/ai';
import { listThemes } from '@gerak/themes';
import { z } from 'zod';
import type { McpTool } from '../types';
import { fail, ok } from './common';

const input = z.object({
  query: z.string().min(1).max(200).describe('What you need, e.g. "ship at night" or "volcano". Indonesian or English.'),
  themeId: z.string().optional().describe('Restrict to one theme\'s library (plus your own saved props).'),
  limit: z.number().int().min(1).max(30).default(12).describe('Max library results (1–30).'),
});

export const searchLibraryTool: McpTool<typeof input> = {
  name: 'gerak_search_library',
  description:
    'Search ready-made props, scene kits and icons. Results give the EXACT ids to use: `libraryId` for illustration elements (with movable parts for partMotion) and set/name for icon elements. If nothing fits, draw an SVG yourself and use gerak_import_svg.',
  input,
  async run({ query, themeId, limit }, { services }) {
    const themes = listThemes();
    if (themeId !== undefined && !themes.some((t) => t.id === themeId)) {
      return fail(`Unknown themeId "${themeId}". Valid theme ids: ${themes.map((t) => t.id).join(', ')}.`);
    }
    const themeItems: LibraryItem[] = themeId !== undefined ? themeLibraryItemsFor(themeId) : [...new Map(themes.flatMap((t) => themeLibraryItemsFor(t.id)).map((i) => [i.id, i])).values()];
    const items = [...themeItems, ...(await services.userLibrary.items())];
    const hits = createLibraryIndex(items).search(query, { limit, ...(themeId !== undefined ? { themeId } : {}) });
    const icons = await searchIcons(query, Math.min(limit, 10), { fuzzy: false });
    if (hits.length === 0 && icons.length === 0) {
      return ok(`No library props or icons matched "${query}". Draw an SVG yourself and add it with gerak_import_svg, then reference the returned assetId; or try different words.`);
    }
    const parts: string[] = [];
    if (hits.length > 0) parts.push(`LIBRARY (use as source.libraryId on an illustration element):\n${libraryCandidateLines(hits).map((l) => `- ${l}`).join('\n')}`);
    if (icons.length > 0) parts.push(`ICONS (element type "icon", fields set + iconName):\n${icons.map((h) => `- ${h.set}/${h.name}`).join('\n')}`);
    return ok(parts.join('\n\n'));
  },
};
