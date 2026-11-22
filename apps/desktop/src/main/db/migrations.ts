/**
 * Migrasi berurutan; versi basis data = jumlah migrasi yang sudah berjalan (`PRAGMA user_version`).
 * ATURAN: jangan mengubah migrasi yang sudah dirilis. Perubahan skema = tambahkan elemen baru di akhir.
 * SQL ditulis tangan (bukan hasil drizzle-kit) agar tertanam di bundel main tanpa berkas migrasi terpisah.
 */
export const MIGRATIONS: readonly string[] = [
  /* 1 — skema awal (docs/02 §6.2) */
  `
  CREATE TABLE projects (
    id text PRIMARY KEY NOT NULL,
    title text NOT NULL,
    path text NOT NULL,
    aspect text NOT NULL,
    duration_sec real DEFAULT 0 NOT NULL,
    theme_id text NOT NULL,
    thumb_path text,
    created_at text NOT NULL,
    updated_at text NOT NULL,
    last_opened_at text
  );
  CREATE UNIQUE INDEX projects_path_unique ON projects (path);
  CREATE INDEX projects_last_opened_idx ON projects (last_opened_at);

  CREATE TABLE usage (
    id integer PRIMARY KEY AUTOINCREMENT NOT NULL,
    project_id text REFERENCES projects(id) ON DELETE SET NULL,
    provider text NOT NULL,
    model text NOT NULL,
    input_tokens integer DEFAULT 0 NOT NULL,
    output_tokens integer DEFAULT 0 NOT NULL,
    cached_tokens integer DEFAULT 0 NOT NULL,
    cost_usd_estimate real DEFAULT 0 NOT NULL,
    created_at text NOT NULL,
    task text NOT NULL
  );
  CREATE INDEX usage_project_idx ON usage (project_id);
  CREATE INDEX usage_created_idx ON usage (created_at);

  CREATE TABLE renders (
    id text PRIMARY KEY NOT NULL,
    project_id text NOT NULL REFERENCES projects(id) ON DELETE CASCADE,
    preset text NOT NULL,
    status text NOT NULL,
    output_path text,
    started_at text,
    finished_at text,
    error text
  );
  CREATE INDEX renders_project_idx ON renders (project_id);

  CREATE TABLE brand_kits (
    id text PRIMARY KEY NOT NULL,
    name text NOT NULL,
    json text NOT NULL,
    created_at text NOT NULL
  );

  CREATE TABLE templates (
    id text PRIMARY KEY NOT NULL,
    name text NOT NULL,
    source_project_id text,
    json text NOT NULL,
    created_at text NOT NULL
  );
  `,
];
