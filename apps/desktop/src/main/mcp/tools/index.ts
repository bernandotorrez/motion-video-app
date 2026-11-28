import type { z } from 'zod';
import type { McpTool } from '../types';
import { applyRecipeTool } from './applyRecipe';
import { audioTool } from './audio';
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

/** Semua alat MCP yang diiklankan, urut menurut alur pemakaian. */
export function registerTools(): readonly McpTool[] {
  return [
    guideTool,
    searchLibraryTool,
    listProjectsTool,
    getProjectTool,
    createProjectTool,
    importSvgTool,
    applyRecipeTool,
    writeSceneTool,
    editSceneTool,
    deleteSceneTool,
    reorderScenesTool,
    previewFramesTool,
    audioTool,
    renderTool,
  ] as unknown as McpTool<z.ZodType>[];
}
