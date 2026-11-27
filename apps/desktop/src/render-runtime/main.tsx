import { Composition, ReadinessRegistry } from '@gerak/engine';
import { ProjectDocument, type ProjectDocumentData } from '@gerak/scene-spec';
import { resolveThemeLut, resolveThemeSvg, toRenderTheme } from '@gerak/themes';
import { useSyncExternalStore } from 'react';
import { flushSync } from 'react-dom';
import { createRoot } from 'react-dom/client';
import type { CodeHost } from '../sandbox-host/CodeHost';
import { createCodeHost, docHasCode } from '../sandbox-host/useCodeHost';

/**
 * Halaman yang dimuat jendela offscreen saat ekspor/thumbnail (T-087). Ukuran jendela = ukuran keluaran persis, jadi
 * komposisi digambar selebar viewport. Tanpa UI aplikasi, tanpa jaringan; semua visual = fungsi murni dari (dokumen, frame).
 * Main memberi perintah lewat jembatan `window.gerakRender` (preload): `load(doc)` lalu `seek(frame)` yang resolve saat siap.
 */
interface RuntimeState {
  doc: ProjectDocumentData | undefined;
  frame: number;
}

const registry = new ReadinessRegistry();
/** Dibuat sekali saat dokumen pertama yang berisi elemen code dimuat (render selalu menunggu hasil sandbox). */
let codeHost: CodeHost | undefined;
/** Galat elemen code pada frame yang sedang dirender: ekspor berhenti dengan pesan, bukan frame kosong diam-diam. */
let codeFailure: string | undefined;
let state: RuntimeState = { doc: undefined, frame: 0 };
const listeners = new Set<() => void>();
const set = (next: RuntimeState) => {
  state = next;
  listeners.forEach((l) => l());
};
const subscribe = (l: () => void) => {
  listeners.add(l);
  return () => listeners.delete(l);
};

/** Dua kali paint: setelah ini frame yang diminta benar-benar sudah tergambar (bukan hanya sudah dirender React). */
const nextPaint = () => new Promise<void>((resolve) => requestAnimationFrame(() => requestAnimationFrame(() => resolve())));

async function settle(): Promise<void> {
  await registry.waitUntilReady({ timeoutMs: 15_000, settle: nextPaint });
}

function App() {
  const { doc, frame } = useSyncExternalStore(subscribe, () => state);
  if (!doc) return <div data-render-runtime="ready" />;
  const assetUrl = (assetId: string) => {
    const asset = doc.assets.find((a) => a.id === assetId);
    return asset ? `gerak-asset://${doc.id}/${asset.path}` : undefined;
  };
  return (
    <div data-render-runtime="ready" data-frame={frame} style={{ width: '100vw', height: '100vh', overflow: 'hidden' }}>
      <Composition
        doc={doc}
        frame={frame}
        mode="render"
        outputWidth={window.innerWidth}
        theme={toRenderTheme(doc.settings.themeId)}
        svgSource={resolveThemeSvg}
        lutSource={resolveThemeLut}
        assetUrl={assetUrl}
        readiness={registry}
        {...(codeHost ? { codeRunner: codeHost } : {})}
      />
    </div>
  );
}

const root = document.getElementById('root');
if (!root) throw new Error('Elemen #root tidak ditemukan');
const reactRoot = createRoot(root);
flushSync(() => reactRoot.render(<App />));

window.gerakRender?.register({
  async load(raw) {
    const parsed = ProjectDocument.parse(raw);
    if (!codeHost && docHasCode(parsed)) codeHost = createCodeHost('render', (elementId, r) => (codeFailure = `${elementId} (${r.phase}): ${r.message}`));
    flushSync(() => set({ doc: parsed, frame: 0 }));
    await settle();
  },
  async seek(frame) {
    if (!Number.isFinite(frame)) throw new RangeError('Frame harus bilangan');
    const next = Math.max(0, frame);
    // Frame yang sama dengan yang sudah digambar (mis. frame 0 sesudah load) tidak digambar ulang, jadi galatnya dipertahankan.
    if (next !== state.frame) codeFailure = undefined;
    flushSync(() => set({ doc: state.doc, frame: next }));
    await settle();
    if (codeFailure) throw new Error(`CODE_SCENE_TIMEOUT: ${codeFailure}`);
  },
});
