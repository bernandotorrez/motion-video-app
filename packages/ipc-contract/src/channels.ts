import { z } from 'zod';
import { ProjectDocument } from '@gerak/scene-spec';
import { ClaudeCodeStatus, EasySetupResult, InstallSkillRequest, InstallSkillResult } from './claudeCode';
import { ThumbsRequest, ThumbsResult, GenerateCoversRequest, GenerateCoversResult } from './thumbs';
import { ExportCaptionsRequest, ExportCaptionsResult, RenderEstimate, RenderEstimateRequest, RenderFileRequest, RenderPickOutputRequest, RenderPickOutputResult, RenderRequest } from './render';
import {
  AddSfxInput,
  AttachMusicInput,
  AudioLibraryListResult,
  CostEstimateData,
  EstimateCostInput,
  GenerateScenesRequest,
  GenerateVoiceInput,
  JobStarted,
  ListModelsInput,
  ListModelsResult,
  ListVoicesInput,
  ListVoicesResult,
  PlanRequest,
  PreviewBuiltinAudioInput,
  PreviewVoiceInput,
  PreviewVoiceResult,
  ProbeProfileInput,
  ProbeProfileResult,
  RegenerateSceneRequest,
  ChatEditRequest,
  DetectBeatsInput,
  GenerateVariationsInput,
  GenerateVariationsResult,
  ImprovePromptInput,
  ImprovePromptResult,
  SuggestHooksInput,
  SuggestHooksResult,
  UsageSummaryResult,
} from './ai';
import { ImportResult, MAX_IMPORT_BYTES } from './assets';
import { BrandKit } from './brandKit';
import { SaveFromAssetInput, UserPropSummary } from './library';
import { CreateProjectInput, PersonalTemplate, ProjectSnapshotSummary, ProjectSummary } from './projects';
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
  /** Hak fitur Pro (dicek di main, ADR-008); UI hanya mencerminkan, penegakan tetap di main. */
  'app:entitlements': { input: z.void(), output: z.object({ pro: z.boolean() }) },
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
  /** Apakah elemen code proyek ini boleh dijalankan (proyek impor dari luar butuh persetujuan sekali). */
  'project:codeTrust': { input: z.object({ id: z.string() }), output: z.object({ trusted: z.boolean() }) },
  'project:trustCode': { input: z.object({ id: z.string() }), output: z.object({ trusted: z.literal(true) }) },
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
  /** Daftar model dari API penyedia aktif atau cadangan statis (T-052). */
  'ai:listModels': { input: ListModelsInput, output: ListModelsResult },
  /** Menjalankan probe kemampuan pada profil kustom & menyimpan hasilnya ke pengaturan (T-178). */
  'ai:probeProfile': { input: ProbeProfileInput, output: ProbeProfileResult },
  /** Perbaikan brief + judul otomatis memakai model `light` (T-080, T-169). */
  'ai:improvePrompt': { input: ImprovePromptInput, output: ImprovePromptResult },
  /** Skor kekuatan hook 3 detik pertama & 3 alternatif narasi pembuka (T-169). */
  'ai:suggestHooks': { input: SuggestHooksInput, output: SuggestHooksResult },
  /** Membuat 3 variasi layout/animasi untuk satu adegan agar pengguna memilih versi terbaik (T-079). */
  'ai:generateVariations': { input: GenerateVariationsInput, output: GenerateVariationsResult },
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
  /** Mengekspor takarir menjadi berkas `.srt` atau `.vtt` (T-094). */
  'render:exportCaptions': { input: ExportCaptionsRequest, output: ExportCaptionsResult },
  /** Thumbnail adegan + poster proyek di latar (antrean prioritas rendah); adegan yang tak berubah tidak digambar ulang. */
  'thumbs:generate': { input: ThumbsRequest, output: ThumbsResult },
  /** Membuat PNG cover YouTube 1280x720 dan vertical cover 1080x1920 (T-166). */
  'thumbs:generateCovers': { input: GenerateCoversRequest, output: GenerateCoversResult },
  /** Daftar prop Pustaka Saya (terbaru dulu). */
  'library:list': { input: z.void(), output: z.array(UserPropSummary) },
  /** Menyalin SVG aset proyek ke `userData/library` agar bisa dipakai ulang di proyek lain tanpa biaya token. */
  'library:saveFromAsset': { input: SaveFromAssetInput, output: UserPropSummary },
  'library:remove': { input: z.object({ id: z.string().regex(/^user\/[a-z0-9-]+$/) }), output: z.void() },
  /** Daftar suara TTS tersedia untuk ElevenLabs atau Gemini (T-097/T-098). */
  'tts:listVoices': { input: ListVoicesInput, output: ListVoicesResult },
  /** Sampel suara 1 kalimat ter-cache untuk tombol Dengar contoh di Onboarding/Pengaturan. */
  'tts:previewVoice': { input: PreviewVoiceInput, output: PreviewVoiceResult },
  /** Stage VOICE: menghasilkan VO per adegan storyboard, memperbarui durasi & words proyek (T-100). */
  'tts:generateVoice': { input: GenerateVoiceInput, output: z.strictObject({ synthesizedCount: z.number().int(), skippedCount: z.number().int(), doc: ProjectDocument }) },
  /** Katalog musik & SFX CC0 bawaan (T-105). */
  'audio:listLibrary': { input: z.void(), output: AudioLibraryListResult },
  /** Buffer WAV pendek untuk pratinjau musik/SFX CC0 di UI. */
  'audio:previewBuiltin': { input: PreviewBuiltinAudioInput, output: z.strictObject({ base64Wav: z.string(), mime: z.literal('audio/wav') }) },
  /** Memasang musik latar CC0 ke proyek sebagai aset dan mengisi `doc.audio.music`. */
  'audio:attachMusic': { input: AttachMusicInput, output: z.strictObject({ doc: ProjectDocument }) },
  /** Menambahkan efek suara CC0 ke `doc.audio.sfx`. */
  'audio:addSfx': { input: AddSfxInput, output: z.strictObject({ doc: ProjectDocument }) },
  /** Mendeteksi BPM & beat frames dari musik proyek (`T-164`). */
  'audio:detectBeats': { input: DetectBeatsInput, output: z.strictObject({ bpm: z.number(), beats: z.array(z.number().int()), doc: ProjectDocument }) },
  /** Daftar seluruh Brand Kit tersimpan (T-077). */
  'brandKit:list': { input: z.void(), output: z.strictObject({ kits: z.array(BrandKit) }) },
  /** Simpan atau perbarui Brand Kit (CRUD SQLite, T-077). */
  'brandKit:save': { input: BrandKit, output: z.strictObject({ kit: BrandKit }) },
  /** Hapus Brand Kit menurut ID. */
  'brandKit:delete': { input: z.object({ id: z.string().min(1).max(64) }), output: z.strictObject({ ok: z.boolean() }) },
  /** Daftar snapshot riwayat proyek di `history/` (T-078). */
  'project:listSnapshots': { input: z.object({ id: z.string() }), output: z.array(ProjectSnapshotSummary) },
  /** Menyimpan snapshot manual (`Cmd/Ctrl+S`, T-078). */
  'project:createSnapshot': { input: z.object({ id: z.string(), label: z.string().max(80).optional(), doc: ProjectDocument.optional() }), output: ProjectSnapshotSummary },
  /** Memulihkan snapshot ke proyek aktif & mengembalikan dokumen hasil migrasi (T-078). */
  'project:restoreSnapshot': { input: z.object({ id: z.string(), snapshotId: z.string().min(1).max(120) }), output: ProjectDocument },
  /** Daftar template pribadi tersimpan di SQLite (T-081). */
  'template:list': { input: z.void(), output: z.array(PersonalTemplate) },
  /** Menyimpan struktur proyek menjadi template pribadi tanpa membawa ID/history lama (T-081). */
  'template:saveFromProject': { input: z.object({ projectId: z.string(), name: z.string().trim().min(1).max(80) }), output: PersonalTemplate },
  /** Membuat proyek baru dari template pribadi (T-081). */
  'template:createProject': { input: z.object({ templateId: z.string().min(1), title: z.string().trim().min(1).max(120).optional() }), output: ProjectDocument },
  /** Menghapus template pribadi menurut ID (T-081). */
  'template:delete': { input: z.object({ templateId: z.string().min(1) }), output: z.void() },
  /** Mengekspor proyek menjadi arsip `.gerak` ZIP portabel (T-081). */
  'template:exportGerak': { input: z.object({ projectId: z.string() }), output: z.strictObject({ path: z.string(), bytes: z.number().int(), entryCount: z.number().int() }) },
  /** Mengimpor arsip `.gerak` ZIP (menolak path traversal & symlink; T-081). */
  'template:importGerak': {
    input: z.object({
      bytes: z.instanceof(Uint8Array).refine((d) => d.byteLength <= 50 * 1024 * 1024, 'berkas terlalu besar').optional(),
      useDialog: z.boolean().optional(),
    }),
    output: ProjectDocument.nullable(),
  },
  /** Ringkasan pemakaian token & perkiraan biaya dari SQLite `usage` (T-083). */
  'usage:summary': { input: z.void(), output: UsageSummaryResult },
  /** Status skill Claude Code dan perintah pemasangan MCP (T-181). */
  'claudeCode:status': { input: z.void(), output: ClaudeCodeStatus },
  /** Memasang skill ke ~/.claude/skills/gerak/SKILL.md (jalur ditentukan main). Dipanggil hanya setelah pengguna menyetujui. */
  'claudeCode:installSkill': { input: InstallSkillRequest, output: InstallSkillResult },
  /** Pemasangan 1-klik untuk orang awam: skill Claude + registrasi MCP otomatis + plugin Antigravity/Gemini. */
  'claudeCode:easySetup': { input: InstallSkillRequest, output: EasySetupResult },
} as const satisfies Record<string, ChannelDef>;

export type ChannelName = keyof typeof channels;
/** Tipe yang dikirim renderer. */
export type ChannelInput<C extends ChannelName> = z.input<(typeof channels)[C]['input']>;
/** Tipe yang diterima handler di main (setelah parse, termasuk default). */
export type HandlerInput<C extends ChannelName> = z.output<(typeof channels)[C]['input']>;
export type ChannelOutput<C extends ChannelName> = z.output<(typeof channels)[C]['output']>;
