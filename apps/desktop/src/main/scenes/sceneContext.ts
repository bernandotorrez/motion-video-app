import { createLibraryIndex, resolveThemeColor, themeLibraryItemsFor, themeValidationIds, type LibraryIndex, type LibraryItem } from '@gerak/ai';
import type { ProjectDocumentData, ValidationContext } from '@gerak/scene-spec';

/**
 * Konteks validasi + pustaka untuk satu proyek, dipakai SAMA oleh pipeline AI dan alat MCP (spec saluran Claude Code §5.2):
 * id pustaka sah = pustaka tema + item pustaka pengguna, warna tema ter-resolve, daftar ikon yang diberikan pemanggil.
 */
export function buildSceneContext(
  project: ProjectDocumentData,
  userItems: readonly LibraryItem[],
  icons: ReadonlySet<string>,
): { validation: ValidationContext; library: LibraryIndex | undefined } {
  const themeLibIds = themeValidationIds();
  const allLibraryItems = [...themeLibraryItemsFor(project.settings.themeId), ...userItems];
  const validation: ValidationContext = {
    icons,
    resolveColor: (c: string) => resolveThemeColor(c, project.settings.themeId),
    libraryIds: {
      ...themeLibIds,
      illustration: new Set([...(themeLibIds.illustration ?? []), ...userItems.map((u) => u.id)]),
    },
  };
  const library = allLibraryItems.length > 0 ? createLibraryIndex(allLibraryItems) : undefined;
  return { validation, library };
}
