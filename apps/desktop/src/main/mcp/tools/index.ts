import type { z } from 'zod';
import type { McpTool } from '../types';
import { createProjectTool } from './createProject';
import { deleteSceneTool } from './deleteScene';
import { editSceneTool } from './editScene';
import { guideTool } from './guide';
import { importSvgTool } from './importSvg';
import { getProjectTool, listProjectsTool } from './projects';
import { previewFramesTool } from './previewFrames';
import { renderTool } from './render';
import { reorderScenesTool } from './reorderScenes';
import { searchLibraryTool } from './searchLibrary';
import { writeSceneTool } from './writeScene';

/** Semua alat MCP yang diiklankan, urut menurut alur pemakaian (diisi bertahap oleh Task 4–7 rencana saluran Claude Code). */
export function registerTools(): readonly McpTool[] {
  return [guideTool, searchLibraryTool, listProjectsTool, getProjectTool, createProjectTool, importSvgTool, writeSceneTool, editSceneTool, deleteSceneTool, reorderScenesTool, previewFramesTool, renderTool] as unknown as McpTool<z.ZodType>[];
}
