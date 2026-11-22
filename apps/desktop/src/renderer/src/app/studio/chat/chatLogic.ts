import { applyIdPatch, type PatchOp, type ProjectDocumentData } from '@gerak/scene-spec';
import type { ChatEditResultData } from '@gerak/ipc-contract';

export interface ChangeInfo {
  /** Operasi yang diterapkan dan kebalikannya (membatalkan TEPAT perubahan ini, walau ada edit lain sesudahnya). */
  ops: PatchOp[];
  inverse: PatchOp[];
  count: number;
  /** Nama elemen/adegan yang berubah untuk ringkasan, dan sasaran tombol "Lihat". */
  targetName: string;
  target: { sceneId: string; elementId?: string } | undefined;
  undone: boolean;
}

export interface ChatMessage {
  id: string;
  role: 'user' | 'assistant';
  text: string;
  /** Kunci i18n galat (balasan gagal). */
  errorKey?: string;
  change?: ChangeInfo;
  /** Meminta regenerasi adegan (butuh konfirmasi). */
  regenerate?: { sceneIds: string[]; reason: string; resolved?: 'confirmed' | 'dismissed' };
}

/** `/scenes/@s1/elements/@e3/style/size` → `{ sceneId: 's1', elementId: 'e3' }`. */
export function targetOf(path: string): { sceneId: string; elementId?: string } | undefined {
  const scene = /\/scenes\/@([^/]+)/.exec(path);
  if (!scene) return undefined;
  const element = /\/elements\/@([^/]+)/.exec(path);
  return { sceneId: scene[1]!, ...(element ? { elementId: element[1]! } : {}) };
}

const pathOf = (op: PatchOp): string => op.path;

/** Sasaran "Lihat": operasi pertama yang menunjuk adegan/elemen. */
export function revealTarget(ops: readonly PatchOp[]): ChangeInfo['target'] {
  for (const op of ops) {
    const t = targetOf(pathOf(op));
    if (t) return t;
  }
  return undefined;
}

function nameOfTarget(doc: ProjectDocumentData, target: ChangeInfo['target']): string {
  if (!target) return '';
  const scene = doc.scenes.find((s) => s.id === target.sceneId);
  if (!scene) return '';
  if (!target.elementId) return scene.name;
  const find = (list: typeof scene.elements): string | undefined => {
    for (const e of list) {
      if (e.id === target.elementId) return e.name;
      if (e.type === 'group') {
        const hit = find(e.children);
        if (hit) return hit;
      }
    }
    return undefined;
  };
  return find(scene.elements) ?? scene.name;
}

export type ApplyOutcome = { ok: true; doc: ProjectDocumentData; change: ChangeInfo } | { ok: false; reason: string };

/** Menerapkan patch hasil AI ke dokumen TERKINI di renderer (bisa lebih baru dari yang dilihat main); gagal → dokumen tak disentuh. */
export function applyChatPatch(current: ProjectDocumentData, ops: readonly PatchOp[]): ApplyOutcome {
  const applied = applyIdPatch(current, ops);
  if (!applied.ok) return { ok: false, reason: applied.error.message };
  const target = revealTarget(ops);
  return { ok: true, doc: applied.doc, change: { ops: [...ops], inverse: applied.inverse, count: ops.length, targetName: nameOfTarget(applied.doc, target), target, undone: false } };
}

/** Membatalkan tepat satu perubahan chat dengan menerapkan kebalikannya pada dokumen terkini. */
export function undoChatChange(current: ProjectDocumentData, change: ChangeInfo): { ok: true; doc: ProjectDocumentData } | { ok: false; reason: string } {
  const applied = applyIdPatch(current, change.inverse);
  return applied.ok ? { ok: true, doc: applied.doc } : { ok: false, reason: applied.error.message };
}

/** Saran cepat kontekstual (docs/05 §7.3). Kunci i18n `studio.chat.suggestions.<kunci>`. */
export const SUGGESTIONS_NO_SELECTION = ['faster', 'background', 'captions'] as const;
export const SUGGESTIONS_ELEMENT = ['bigger', 'bouncier', 'icon'] as const;
export const suggestionsFor = (hasElement: boolean): readonly string[] => (hasElement ? SUGGESTIONS_ELEMENT : SUGGESTIONS_NO_SELECTION);

export const toTurns = (messages: readonly ChatMessage[]): { role: 'user' | 'assistant'; text: string }[] =>
  messages.filter((m) => !m.errorKey && m.text.trim() !== '').map((m) => ({ role: m.role, text: m.text.slice(0, 2000) }));

/** Memeriksa payload `job:done` dari `ai:chatEdit` (batas kepercayaan: renderer tidak menerima bentuk bebas). */
export function parseEditResult(raw: unknown, schema: { safeParse(v: unknown): { success: true; data: ChatEditResultData } | { success: false } }): ChatEditResultData | undefined {
  const r = schema.safeParse(raw);
  return r.success ? r.data : undefined;
}
