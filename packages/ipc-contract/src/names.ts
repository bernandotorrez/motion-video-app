/**
 * Daftar nama channel/event TANPA mengimpor Zod, agar preload (sandbox) tetap kecil.
 * Tes `names.test.ts` memastikan daftar ini selalu sama dengan `channels` dan `events`.
 */
export const CHANNEL_NAMES = ['app:entitlements', 'app:ping', 'log:report', 'settings:get', 'settings:set', 'settings:takeResetNotice', 'secrets:status', 'secrets:set', 'secrets:has', 'secrets:delete', 'secrets:test', 'project:list', 'project:create', 'project:open', 'project:codeTrust', 'project:trustCode', 'project:save', 'project:rename', 'project:duplicate', 'project:rescan', 'project:delete', 'project:listSnapshots', 'project:createSnapshot', 'project:restoreSnapshot', 'asset:pick', 'asset:importBytes', 'ai:estimateCost', 'ai:plan', 'ai:generateScenes', 'ai:regenerateScene', 'ai:chatEdit', 'ai:cancel', 'ai:listModels', 'ai:probeProfile', 'ai:improvePrompt', 'ai:suggestHooks', 'ai:generateVariations', 'render:start', 'render:estimate', 'render:pickOutput', 'render:openFile', 'render:cancel', 'render:exportCaptions', 'thumbs:generate', 'thumbs:generateCovers', 'library:list', 'library:saveFromAsset', 'library:remove', 'tts:listVoices', 'tts:previewVoice', 'tts:generateVoice', 'audio:listLibrary', 'audio:previewBuiltin', 'audio:attachMusic', 'audio:addSfx', 'audio:detectBeats', 'brandKit:list', 'brandKit:save', 'brandKit:delete', 'template:list', 'template:saveFromProject', 'template:createProject', 'template:delete', 'template:exportGerak', 'template:importGerak', 'usage:summary', 'claudeCode:status', 'claudeCode:installSkill', 'claudeCode:easySetup'] as const;
export const EVENT_NAMES = ['job:progress', 'job:delta', 'job:done', 'job:error', 'settings:changed'] as const;

export const EVENT_CHANNEL_PREFIX = 'gerak:event:';

export const isChannelName = (value: unknown): value is (typeof CHANNEL_NAMES)[number] =>
  typeof value === 'string' && (CHANNEL_NAMES as readonly string[]).includes(value);
export const isEventName = (value: unknown): value is (typeof EVENT_NAMES)[number] =>
  typeof value === 'string' && (EVENT_NAMES as readonly string[]).includes(value);
