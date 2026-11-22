import { z } from 'zod';
import { ProjectDocument } from '@gerak/scene-spec';
import { ThumbsRequest, ThumbsResult } from './thumbs';
import { RenderEstimate, RenderEstimateRequest, RenderFileRequest, RenderPickOutputRequest, RenderPickOutputResult, RenderRequest } from './render';
import { CostEstimateData, EstimateCostInput, GenerateScenesRequest, JobStarted, PlanRequest, RegenerateSceneRequest, ChatEditRequest } from './ai';
import { ImportResult, MAX_IMPORT_BYTES } from './assets';
import { SaveFromAssetInput, UserPropSummary } from './library';
import { CreateProjectInput, ProjectSummary } from './projects';
import { SecretRef, SecretsStatus, SecretTestResult, SecretValue } from './secrets';
import { Settings, SettingsPatch } from './settings';

export interface ChannelDef {
  input: z.ZodType;
  output: z.ZodType;
}

/**
 * Semua channel `invoke` (renderer → main). Setiap channel baru didaftarkan di sini beserta
 * skema Zod input/output; main memvalidasi input sebelum handler dipanggil.
 * Nama channel juga harus ditambahkan ke `CHANNEL_NAMES` di `names.ts` (dijaga oleh tes).
 */
export const channels = {
  'app:ping': {
    input: z.object({ message: z.string().min(1).max(200) }),
    output: z.object({ pong: z.string(), at: z.string(), appVersion: z.string() }),
  },
  /** Renderer melaporkan error tak tertangani ke log di main (isi akan diredaksi). */
  'log:report': {
    input: z.object({
      level: z.enum(['error', 'warn']),
      message: z.string().max(2000),
      stack: z.string().max(8000).optional(),
      source: z.string().max(200).optional(),
    }),
    output: z.void(),
  },
  'settings:get': { input: z.void(), output: Settings },
  /** Menggabungkan perubahan sebagian; mengembalikan settings utuh setelah digabung dan divalidasi. */
  'settings:set': { input: SettingsPatch, output: Settings },
  /**
   * Apakah berkas settings rusak dan direset saat startup. Mengembalikan true sekali saja (lalu dikosongkan)
   * agar toast "Pengaturan direset" tidak muncul berulang.
   */
  'settings:takeResetNotice': { input: z.void(), output: z.object({ reset: z.boolean() }) },
  /** Backend penyimpanan rahasia yang aktif; UI memakainya untuk peringatan Linux tanpa keyring. */
  'secrets:status': { input: z.void(), output: SecretsStatus },
  /**
   * Menyimpan key terenkripsi (safeStorage). Pada backend `basic-text` ditolak kecuali pengguna sudah menyetujui
   * (`acceptInsecure`) setelah melihat peringatan.
   */
  'secrets:set': { input: z.object({ ref: SecretRef, key: SecretValue, acceptInsecure: z.boolean().optional() }), output: z.object({ ok: z.literal(true) }) },
  /** Ada/tidaknya key. TIDAK PERNAH mengembalikan nilainya. */
  'secrets:has': { input: z.object({ ref: SecretRef }), output: z.boolean() },
  'secrets:delete': { input: z.object({ ref: SecretRef }), output: z.void() },
  /** Menguji key tersimpan dengan panggilan kecil ke penyedia (dari main). */
  'secrets:test': { input: z.object({ ref: SecretRef }), output: SecretTestResult },
  /** Daftar proyek (terbaru dibuka dulu). `query` mencari di judul tanpa membedakan huruf besar/kecil. */
  'project:list': { input: z.object({ query: z.string().max(120).optional() }), output: z.array(ProjectSummary) },
  'project:create': { input: CreateProjectInput, output: ProjectDocument },
  'project:open': { input: z.object({ id: z.string() }), output: ProjectDocument },
  'project:save': { input: z.object({ id: z.string(), doc: ProjectDocument }), output: z.object({ savedAt: z.string() }) },
  'project:rename': { input: z.object({ id: z.string(), title: z.string().trim().min(1).max(120) }), output: ProjectSummary },
  'project:duplicate': { input: z.object({ id: z.string() }), output: ProjectSummary },
  /** Pindai ulang folder proyek untuk menambahkan proyek yang belum terindeks (mis. disalin manual). */
  'project:rescan': { input: z.void(), output: z.object({ found: z.number().int(), skipped: z.number().int() }) },
  /** Memindahkan folder proyek ke Trash/Recycle Bin OS (bisa dipulihkan lewat OS). */
  'project:delete': { input: z.object({ id: z.string() }), output: z.void() },
  /**
   * Membuka dialog berkas NATIVE di main lalu mengimpor pilihan ke proyek. Renderer sengaja tidak boleh mengirim
   * path: path dari renderer yang terkompromi bisa dipakai membaca berkas gambar/font mana pun di disk.
   */
  'asset:pick': { input: z.object({ projectId: z.string() }), output: ImportResult },
  /** Impor dari byte (drag-and-drop/tempel). Renderer memberi ISI berkas, bukan path. */
  'asset:importBytes': {
    input: z.object({
      projectId: z.string(),
      name: z.string().min(1).max(260),
      data: z.instanceof(Uint8Array).refine((d) => d.byteLength <= MAX_IMPORT_BYTES, 'berkas terlalu besar'),
    }),
    output: ImportResult.shape.outcomes.element,
  },
  /** Perkiraan biaya & waktu generate (angka dihitung di main dari tabel harga `packages/ai/src/pricing.ts`; renderer tidak punya harga). */
  'ai:estimateCost': { input: EstimateCostInput, output: CostEstimateData },
  /** Memulai PLAN/SEGMENT sebagai job; hasil lewat `job:*` dan tersimpan di storyboard proyek. */
  'ai:plan': { input: PlanRequest, output: JobStarted },
  /** Memulai ANIMATE + REPAIR + auto-fix sebagai job; tiap adegan disimpan ke proyek begitu selesai. */
  'ai:generateScenes': { input: GenerateScenesRequest, output: JobStarted },
  /** Menulis ulang satu adegan storyboard sebagai job; hanya adegan itu yang berubah (status kembali `draft`). */
  'ai:regenerateScene': { input: RegenerateSceneRequest, output: JobStarted },
  /** Edit lewat chat sebagai job: balasan mengalir lewat `job:delta` (kind `reply`), hasil + patch lewat `job:done` (`ChatEditResult`). Tidak menyimpan apa pun: renderer menerapkan patch. */
  'ai:chatEdit': { input: ChatEditRequest, output: JobStarted },
  /** Menghentikan job AI: permintaan yang berjalan dibatalkan, yang belum mulai tidak dikirim. Tidak melempar bila job sudah selesai. */
  'ai:cancel': { input: z.object({ jobId: z.string() }), output: z.void() },
  /** Ekspor MP4 sebagai job (`job:progress`, `job:delta` kind `render`, `job:done` = `RenderResult`). Satu ekspor per proyek. */
  'render:start': { input: RenderRequest, output: JobStarted },
  /** Perkiraan ukuran, waktu, dan ekspor yang bisa dilanjutkan untuk dialog Ekspor. */
  'render:estimate': { input: RenderEstimateRequest, output: RenderEstimate },
  /** Dialog simpan OS → token lokasi untuk `render:start` (`null` = dibatalkan). */
  'render:pickOutput': { input: RenderPickOutputRequest, output: RenderPickOutputResult },
  /** Membuka berkas hasil atau menampilkannya di folder (hanya hasil ekspor aplikasi ini). */
  'render:openFile': { input: RenderFileRequest, output: z.void() },
  /** Membatalkan ekspor: proses ffmpeg dimatikan dan berkas sementara dibersihkan. Tidak melempar bila sudah selesai. */
  'render:cancel': { input: z.object({ jobId: z.string() }), output: z.void() },
  /** Thumbnail adegan + poster proyek di latar (antrean prioritas rendah); adegan yang tak berubah tidak digambar ulang. */
  'thumbs:generate': { input: ThumbsRequest, output: ThumbsResult },
  /** Daftar prop Pustaka Saya (terbaru dulu). */
  'library:list': { input: z.void(), output: z.array(UserPropSummary) },
  /** Menyalin SVG aset proyek ke `userData/library` agar bisa dipakai ulang di proyek lain tanpa biaya token. */
  'library:saveFromAsset': { input: SaveFromAssetInput, output: UserPropSummary },
  'library:remove': { input: z.object({ id: z.string().regex(/^user\/[a-z0-9-]+$/) }), output: z.void() },
} as const satisfies Record<string, ChannelDef>;

export type ChannelName = keyof typeof channels;
/** Tipe yang dikirim renderer. */
export type ChannelInput<C extends ChannelName> = z.input<(typeof channels)[C]['input']>;
/** Tipe yang diterima handler di main (setelah parse, termasuk default). */
export type HandlerInput<C extends ChannelName> = z.output<(typeof channels)[C]['input']>;
export type ChannelOutput<C extends ChannelName> = z.output<(typeof channels)[C]['output']>;
