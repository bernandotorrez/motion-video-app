import type { CodeSmokeTester, CriticRenderFramesFn } from '@gerak/ai';
import type { ProjectDocumentData } from '@gerak/scene-spec';
import type { SettingsData } from '@gerak/ipc-contract';
import type { z } from 'zod';
import type { AssetService } from '../assets/assetService';
import type { UserLibrary } from '../library/userLibrary';
import type { CodeGate } from '../projects/codeGate';
import type { ProjectService } from '../projects/projectService';
import type { RenderService } from '../render/renderService';
import type { createVoiceService } from '../tts/voiceService';
import type { JobHub } from './jobHub';

export type McpContent = { type: 'text'; text: string } | { type: 'image'; data: string; mimeType: 'image/png' };
export interface McpToolResult {
  content: McpContent[];
  isError?: boolean;
}

/** Layanan yang dipakai alat MCP; seluruhnya sama dengan yang dipakai Studio (tidak ada jalur terpisah). */
export interface McpServices {
  projects: ProjectService;
  assets: AssetService;
  userLibrary: UserLibrary;
  settings(): SettingsData;
  entitlements(): { pro: boolean };
  codeGate: CodeGate;
  render: RenderService;
  jobs: JobHub;
  frames: CriticRenderFramesFn;
  /** Layanan suara/musik/SFX (sama dengan Studio); opsional untuk tes lama yang tak menyuntikkannya. */
  voice?: ReturnType<typeof createVoiceService>;
  /** Cek apakah kunci TTS tersedia tanpa memaparkan nilai kunci rahasia. */
  hasTtsKey?(provider: 'elevenlabs' | 'gemini'): Promise<boolean>;
  /** Penguji asap elemen code (jendela tersembunyi); kosong = tanpa uji asap. Pemanggil wajib `close()` setelah selesai. */
  codeSmoke?: (project: ProjectDocumentData) => CodeSmokeTester & { close(): Promise<void> };
  now(): Date;
  newId(): string;
  /** Membatalkan render yang berjalan lalu menunggu sebentar (dipanggil saat stdin ditutup). */
  shutdown(): Promise<void>;
}

export interface McpToolContext {
  services: McpServices;
  /** Gugur bila klien membatalkan permintaan. */
  signal: AbortSignal;
  /** Mengirim `notifications/progress` bila klien meminta (progressToken). */
  progress(pct: number, message?: string): void;
}

export interface McpTool<S extends z.ZodType = z.ZodType> {
  name: string;
  description: string;
  input: S;
  run(input: z.infer<S>, ctx: McpToolContext): Promise<McpToolResult>;
}
