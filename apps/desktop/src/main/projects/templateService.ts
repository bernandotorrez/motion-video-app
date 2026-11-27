import { mkdir, readdir, readFile, rm, writeFile } from 'node:fs/promises';
import { docHasCodeElements } from '../render/stripCode';
import { readCodeTrust, writeCodeTrust } from './codeTrust';
import { dirname, join } from 'node:path';
import { AppError, type PersonalTemplateData } from '@gerak/ipc-contract';
import { migrate, newId, type ProjectDocumentData } from '@gerak/scene-spec';
import { desc, eq } from 'drizzle-orm';
import type { AppDb } from '../db/database';
import { templates } from '../db/schema';
import { createZipArchive, isSafeGerakEntryPath, readZipArchive, sanitizeSvgContent, type ZipEntry } from './gerakArchive';
import type { ProjectService } from './projectService';

export interface TemplateServiceDeps {
  db: AppDb;
  projects: ProjectService;
  projectsDir: () => string;
  pickGerakFile?: () => Promise<Uint8Array | undefined>;
  now?: () => Date;
}

export interface TemplateService {
  list(): PersonalTemplateData[];
  saveFromProject(projectId: string, name: string): Promise<PersonalTemplateData>;
  createProject(templateId: string, title?: string): Promise<ProjectDocumentData>;
  delete(templateId: string): void;
  exportGerak(projectId: string): Promise<{ path: string; bytes: number; entryCount: number }>;
  importGerak(req: { bytes?: Uint8Array | undefined; useDialog?: boolean | undefined }): Promise<ProjectDocumentData | null>;
}

interface StoredTemplatePayload {
  name: string;
  doc: ProjectDocumentData;
  /** false = dibuat dari proyek yang kodenya belum disetujui; proyek turunan juga belum disetujui. */
  codeTrusted?: boolean;
}

async function collectSubdirEntries(baseDir: string, prefix: string): Promise<ZipEntry[]> {
  const out: ZipEntry[] = [];
  let names: string[];
  try {
    names = await readdir(join(baseDir, prefix));
  } catch {
    return out;
  }
  for (const name of names) {
    const full = join(baseDir, prefix, name);
    const rel = `${prefix}/${name}`;
    try {
      const sub = await readdir(full);
      if (sub) {
        out.push(...(await collectSubdirEntries(baseDir, rel)));
        continue;
      }
    } catch {
      // file biasa
    }
    if (!isSafeGerakEntryPath(rel)) continue;
    let data = await readFile(full);
    if (rel.toLowerCase().endsWith('.svg')) {
      data = Buffer.from(sanitizeSvgContent(data.toString('utf8')), 'utf8');
    }
    out.push({ name: rel, data });
  }
  return out;
}

export function createTemplateService(deps: TemplateServiceDeps): TemplateService {
  const now = deps.now ?? (() => new Date());

  return {
    list() {
      const rows = deps.db.select().from(templates).orderBy(desc(templates.createdAt)).all();
      return rows.map((r) => {
        const parsed = JSON.parse(r.json) as StoredTemplatePayload;
        return {
          id: r.id,
          name: r.name,
          aspect: parsed.doc.settings.aspect,
          themeId: parsed.doc.settings.themeId,
          sceneCount: parsed.doc.scenes.length,
          createdAt: r.createdAt,
        };
      });
    },

    async saveFromProject(projectId, name) {
      const cleanName = name.trim().slice(0, 80);
      if (!cleanName) throw new AppError('VALIDATION', 'error.ipc.validation');
      const doc = await deps.projects.open(projectId);
      const createdAt = now().toISOString();
      const id = `tpl-${newId(10)}`;
      const templateDoc: ProjectDocumentData = {
        ...doc,
        meta: {
          ...doc.meta,
          title: cleanName,
          createdAt,
          updatedAt: createdAt,
        },
      };
      const trusted = await readCodeTrust(await deps.projects.folderOf(projectId));
      const payload: StoredTemplatePayload = { name: cleanName, doc: templateDoc, ...(trusted ? {} : { codeTrusted: false }) };
      deps.db
        .insert(templates)
        .values({
          id,
          name: cleanName,
          sourceProjectId: projectId,
          json: JSON.stringify(payload),
          createdAt,
        })
        .run();
      return {
        id,
        name: cleanName,
        aspect: templateDoc.settings.aspect,
        themeId: templateDoc.settings.themeId,
        sceneCount: templateDoc.scenes.length,
        createdAt,
      };
    },

    async createProject(templateId, title) {
      const row = deps.db.select().from(templates).where(eq(templates.id, templateId)).get();
      if (!row) throw new AppError('NOT_FOUND', 'error.project.notFound');
      const payload = JSON.parse(row.json) as StoredTemplatePayload;
      const base = payload.doc;
      const created = await deps.projects.create({
        title: title?.trim() || `${row.name} (baru)`,
        brief: base.meta.brief,
        language: base.meta.language,
        audience: base.meta.audience,
        aspect: base.settings.aspect,
        themeId: base.settings.themeId,
        fps: base.settings.fps,
      });
      const hydrated: ProjectDocumentData = {
        ...base,
        id: created.id,
        meta: {
          ...base.meta,
          title: created.meta.title,
          createdAt: created.meta.createdAt,
          updatedAt: created.meta.updatedAt,
        },
      };
      await deps.projects.save(created.id, hydrated);
      if (payload.codeTrusted === false) await writeCodeTrust(await deps.projects.folderOf(created.id), false);
      return hydrated;
    },

    delete(templateId) {
      deps.db.delete(templates).where(eq(templates.id, templateId)).run();
    },

    async exportGerak(projectId) {
      const doc = await deps.projects.open(projectId);
      const folder = await deps.projects.folderOf(projectId);
      const rendersDir = join(folder, 'renders');
      await mkdir(rendersDir, { recursive: true });
      const entries: ZipEntry[] = [
        { name: 'project.json', data: Buffer.from(JSON.stringify(doc, null, 2), 'utf8') },
        ...(await collectSubdirEntries(folder, 'assets')),
        ...(await collectSubdirEntries(folder, 'audio/vo')),
        ...(await collectSubdirEntries(folder, 'audio/music')),
      ];
      const zipBuffer = createZipArchive(entries);
      const safeTitle =
        doc.meta.title
          .toLowerCase()
          .replace(/[^a-z0-9]+/g, '-')
          .replace(/^-+|-+$/g, '')
          .slice(0, 40) || 'proyek';
      const outPath = join(rendersDir, `${safeTitle}.gerak`);
      await writeFile(outPath, zipBuffer);
      return { path: outPath, bytes: zipBuffer.byteLength, entryCount: entries.length };
    },

    async importGerak(req) {
      let bytes = req.bytes;
      if (!bytes && req.useDialog && deps.pickGerakFile) {
        bytes = await deps.pickGerakFile();
        if (!bytes) return null;
      }
      if (!bytes) throw new AppError('VALIDATION', 'error.ipc.validation', false, 'Tidak ada data arsip .gerak');

      const entries = readZipArchive(bytes);
      const projEntry = entries.find((e) => e.name === 'project.json');
      if (!projEntry) throw new AppError('SPEC_INVALID', 'error.project.corrupt', false, 'project.json tidak ditemukan dalam .gerak');

      let parsedRaw: unknown;
      try {
        parsedRaw = JSON.parse(projEntry.data.toString('utf8'));
      } catch {
        throw new AppError('SPEC_INVALID', 'error.project.corrupt', false, 'project.json rusak');
      }
      const migrated = migrate(parsedRaw);
      if (!migrated.ok) {
        throw new AppError('SPEC_INVALID', 'error.project.corrupt', false, migrated.message);
      }

      const srcDoc = migrated.doc;
      const created = await deps.projects.create({
        title: srcDoc.meta.title,
        brief: srcDoc.meta.brief,
        language: srcDoc.meta.language,
        audience: srcDoc.meta.audience,
        aspect: srcDoc.settings.aspect,
        themeId: srcDoc.settings.themeId,
        fps: srcDoc.settings.fps,
      });

      const destDir = await deps.projects.folderOf(created.id);
      try {
        for (const entry of entries) {
          if (entry.name === 'project.json') continue;
          const destFile = join(destDir, entry.name);
          await mkdir(dirname(destFile), { recursive: true });
          await writeFile(destFile, entry.data);
        }
        const importedDoc: ProjectDocumentData = {
          ...srcDoc,
          id: created.id,
          meta: {
            ...srcDoc.meta,
            createdAt: created.meta.createdAt,
            updatedAt: created.meta.updatedAt,
          },
        };
        await deps.projects.save(created.id, importedDoc);
        // Kode dari berkas orang lain tidak dijalankan sebelum pengguna menyetujuinya (spec custom-code-scene §5.6).
        if (docHasCodeElements(importedDoc)) await writeCodeTrust(destDir, false);
        return importedDoc;
      } catch (e) {
        await rm(destDir, { recursive: true, force: true }).catch(() => undefined);
        throw e;
      }
    },
  };
}
