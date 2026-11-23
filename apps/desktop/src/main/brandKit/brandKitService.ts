import { BrandKit, type BrandKitData } from '@gerak/ipc-contract';
import { eq } from 'drizzle-orm';
import type { OpenedDatabase } from '../db/database';
import { brandKits } from '../db/schema';

type DbHandle = OpenedDatabase['db'];

export interface BrandKitService {
  list(): BrandKitData[];
  save(input: BrandKitData): BrandKitData;
  remove(id: string): boolean;
  getDefault(): BrandKitData | undefined;
}

export function formatBrandKitPromptAddendum(kit: BrandKitData): string {
  const parts: string[] = [`Brand: ${kit.name}`];
  if (kit.toneOfVoice.trim()) parts.push(`Tone/Voice: ${kit.toneOfVoice.trim()}`);
  if (kit.introTagline?.trim()) parts.push(`Intro tagline: ${kit.introTagline.trim()}`);
  if (kit.outroCta?.trim()) parts.push(`Outro CTA: ${kit.outroCta.trim()}`);
  parts.push(`Brand colors: primary ${kit.palette.primary}, accent ${kit.palette.accent}, background ${kit.palette.background}`);
  return parts.join(' | ');
}

/** Layanan CRUD Brand Kit berbasis SQLite (`brand_kits`, T-077). */
export function createBrandKitService(db: DbHandle, now: () => Date = () => new Date()): BrandKitService {
  function list(): BrandKitData[] {
    const rows = db.select().from(brandKits).all();
    const parsed: BrandKitData[] = [];
    for (const row of rows) {
      const res = BrandKit.safeParse(JSON.parse(row.json));
      if (res.success) parsed.push({ ...res.data, createdAt: res.data.createdAt ?? row.createdAt });
    }
    return parsed;
  }

  function save(input: BrandKitData): BrandKitData {
    const createdAt = input.createdAt ?? now().toISOString();
    const record: BrandKitData = BrandKit.parse({ ...input, createdAt });
    if (record.isDefault) {
      // Pastikan hanya ada satu Brand Kit default aktif.
      for (const other of list()) {
        if (other.id !== record.id && other.isDefault) {
          const cleared: BrandKitData = { ...other, isDefault: false };
          db.update(brandKits)
            .set({ json: JSON.stringify(cleared) })
            .where(eq(brandKits.id, other.id))
            .run();
        }
      }
    }
    const existing = db.select().from(brandKits).where(eq(brandKits.id, record.id)).get();
    if (existing) {
      db.update(brandKits)
        .set({ name: record.name, json: JSON.stringify(record) })
        .where(eq(brandKits.id, record.id))
        .run();
    } else {
      db.insert(brandKits)
        .values({ id: record.id, name: record.name, json: JSON.stringify(record), createdAt })
        .run();
    }
    return record;
  }

  function remove(id: string): boolean {
    const existing = db.select().from(brandKits).where(eq(brandKits.id, id)).get();
    if (!existing) return false;
    db.delete(brandKits).where(eq(brandKits.id, id)).run();
    return true;
  }

  function getDefault(): BrandKitData | undefined {
    const all = list();
    return all.find((k) => k.isDefault) ?? all[0];
  }

  return { list, save, remove, getDefault };
}
