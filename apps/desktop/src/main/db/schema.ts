import { index, integer, real, sqliteTable, text } from 'drizzle-orm/sqlite-core';

/**
 * Indeks & statistik (docs/02 §6.2, ADR-004). Sumber kebenaran proyek tetap `project.json` di folder proyek,
 * jadi tabel ini boleh dibuang dan dibangun ulang dari pemindaian folder (T-034).
 * Tanggal disimpan sebagai teks ISO-8601 UTC. Setiap perubahan di sini WAJIB disertai migrasi baru di `migrations.ts`
 * (tes `db.test.ts` membandingkan keduanya).
 */
export const projects = sqliteTable(
  'projects',
  {
    id: text('id').primaryKey(),
    title: text('title').notNull(),
    path: text('path').notNull().unique(),
    aspect: text('aspect').notNull(),
    durationSec: real('duration_sec').notNull().default(0),
    themeId: text('theme_id').notNull(),
    thumbPath: text('thumb_path'),
    createdAt: text('created_at').notNull(),
    updatedAt: text('updated_at').notNull(),
    lastOpenedAt: text('last_opened_at'),
  },
  (t) => [index('projects_last_opened_idx').on(t.lastOpenedAt)],
);

export const usage = sqliteTable(
  'usage',
  {
    id: integer('id').primaryKey({ autoIncrement: true }),
    /** Statistik penggunaan tetap ada walau proyeknya dihapus. */
    projectId: text('project_id').references(() => projects.id, { onDelete: 'set null' }),
    provider: text('provider').notNull(),
    model: text('model').notNull(),
    inputTokens: integer('input_tokens').notNull().default(0),
    outputTokens: integer('output_tokens').notNull().default(0),
    cachedTokens: integer('cached_tokens').notNull().default(0),
    costUsdEstimate: real('cost_usd_estimate').notNull().default(0),
    createdAt: text('created_at').notNull(),
    task: text('task').notNull(),
  },
  (t) => [index('usage_project_idx').on(t.projectId), index('usage_created_idx').on(t.createdAt)],
);

export const RENDER_STATUSES = ['queued', 'running', 'done', 'failed', 'cancelled'] as const;

export const renders = sqliteTable(
  'renders',
  {
    id: text('id').primaryKey(),
    projectId: text('project_id')
      .notNull()
      .references(() => projects.id, { onDelete: 'cascade' }),
    preset: text('preset').notNull(),
    status: text('status', { enum: RENDER_STATUSES }).notNull(),
    outputPath: text('output_path'),
    startedAt: text('started_at'),
    finishedAt: text('finished_at'),
    error: text('error'),
  },
  (t) => [index('renders_project_idx').on(t.projectId)],
);

export const brandKits = sqliteTable('brand_kits', {
  id: text('id').primaryKey(),
  name: text('name').notNull(),
  json: text('json').notNull(),
  createdAt: text('created_at').notNull(),
});

export const templates = sqliteTable('templates', {
  id: text('id').primaryKey(),
  name: text('name').notNull(),
  sourceProjectId: text('source_project_id'),
  json: text('json').notNull(),
  createdAt: text('created_at').notNull(),
});
