import { AppError } from '@gerak/ipc-contract';
import type { ProjectDocumentData } from '@gerak/scene-spec';
import type { McpServices, McpToolResult } from '../types';

export const ok = (text: string): McpToolResult => ({ content: [{ type: 'text', text }] });
export const fail = (text: string): McpToolResult => ({ isError: true, content: [{ type: 'text', text }] });
export const okJson = (value: unknown): McpToolResult => ok(JSON.stringify(value, null, 2));

export const isFailure = (v: unknown): v is McpToolResult => typeof v === 'object' && v !== null && 'content' in v && (v as McpToolResult).isError === true;

/** Membuka proyek; id tak dikenal menjadi galat alat yang menyebut id itu dan id yang sah (bukan pengecualian). */
export async function openProjectOrFail(services: McpServices, projectId: string): Promise<ProjectDocumentData | McpToolResult> {
  try {
    return await services.projects.open(projectId);
  } catch (e) {
    if (!(e instanceof AppError) || e.code !== 'NOT_FOUND') throw e;
    const ids = (await services.projects.list()).map((p) => p.id);
    return fail(`Project "${projectId}" was not found. Existing project ids: ${ids.length > 0 ? ids.join(', ') : '(none; create one with gerak_create_project)'}. Use gerak_list_projects to see them.`);
  }
}
