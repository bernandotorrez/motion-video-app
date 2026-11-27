import type { ProjectDocumentData } from '@gerak/scene-spec';
import { docHasCodeElements, stripCodeElements } from '../render/stripCode';
import { readCodeTrust } from './codeTrust';

/**
 * Gerbang menjalankan elemen code di MAIN (spec custom-code-scene §5.6): kode hanya boleh jalan bila proyeknya sudah
 * disetujui DAN pengaturan `ai.codeScenes` bukan `off`. Dipakai semua jalur render di main (ekspor, thumbnail, cover,
 * CRITIC) sehingga renderer yang lupa/terlambat memeriksa tidak bisa menjalankan kode tanpa persetujuan.
 */
export interface CodeGateDeps {
  folderOf(projectId: string): Promise<string>;
  codeScenes(): 'auto' | 'off';
}

export interface CodeGate {
  runnable(projectId: string): Promise<boolean>;
  /** Dokumen untuk dirender: elemen code dibuang bila tidak boleh dijalankan (tanpa menyentuh disk bila tak ada code). */
  docFor(doc: ProjectDocumentData): Promise<ProjectDocumentData>;
}

export function createCodeGate(deps: CodeGateDeps): CodeGate {
  const runnable = async (projectId: string) => deps.codeScenes() === 'auto' && (await readCodeTrust(await deps.folderOf(projectId)));
  return {
    runnable,
    async docFor(doc) {
      if (!docHasCodeElements(doc)) return doc;
      return (await runnable(doc.id)) ? doc : stripCodeElements(doc);
    },
  };
}

/** Jendela render yang `load()`-nya selalu lewat gerbang. Method lain diteruskan apa adanya. */
export function gateRenderWindow<W extends { load(doc: ProjectDocumentData): Promise<void> }>(win: W, gate: Pick<CodeGate, 'docFor'>): W {
  return { ...win, load: async (doc: ProjectDocumentData) => win.load(await gate.docFor(doc)) };
}
