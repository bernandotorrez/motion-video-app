import { mkdtempSync, rmSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { afterEach, beforeEach, describe, expect, it } from 'vitest';
import { openDatabase, type OpenedDatabase } from '../db/database';
import { createBrandKitService, formatBrandKitPromptAddendum } from './brandKitService';

describe('brandKitService (T-077)', () => {
  let dir: string;
  let opened: OpenedDatabase;

  beforeEach(() => {
    dir = mkdtempSync(join(tmpdir(), 'gerak-bk-'));
    opened = openDatabase(join(dir, 'gerak.db'));
  });

  afterEach(() => {
    opened.close();
    rmSync(dir, { recursive: true, force: true });
  });

  it('CRUD Brand Kit di SQLite + hanya satu default aktif + format prompt tone/voice', () => {
    const svc = createBrandKitService(opened.db, () => new Date('2026-11-23T00:00:00Z'));

    const k1 = svc.save({
      id: 'bk-1',
      name: 'Studio Nusantara',
      palette: { primary: '#1E40AF', secondary: '#0F172A', background: '#FFFFFF', text: '#0F172A', accent: '#F59E0B' },
      fonts: { display: '"Plus Jakarta Sans", sans-serif', body: '"Plus Jakarta Sans", sans-serif' },
      toneOfVoice: 'hangat, ringkas, dan edukatif',
      introTagline: 'Belajar Ringkas',
      outroCta: 'Ikuti sekarang',
      isDefault: true,
    });
    expect(k1.isDefault).toBe(true);
    expect(svc.getDefault()?.id).toBe('bk-1');

    const k2 = svc.save({
      id: 'bk-2',
      name: 'Tekno Neon',
      palette: { primary: '#EC4899', secondary: '#3B82F6', background: '#090D16', text: '#F8FAFC', accent: '#22D3EE' },
      fonts: { display: '"Plus Jakarta Sans", sans-serif', body: '"Plus Jakarta Sans", sans-serif' },
      toneOfVoice: 'tegas modern',
      isDefault: true,
    });
    expect(k2.isDefault).toBe(true);
    expect(svc.list().find((k) => k.id === 'bk-1')?.isDefault).toBe(false);
    expect(svc.getDefault()?.id).toBe('bk-2');

    const addendum = formatBrandKitPromptAddendum(k1);
    expect(addendum).toContain('Studio Nusantara');
    expect(addendum).toContain('hangat, ringkas, dan edukatif');
    expect(addendum).toContain('Belajar Ringkas');

    expect(svc.remove('bk-2')).toBe(true);
    expect(svc.list()).toHaveLength(1);
    expect(svc.remove('missing')).toBe(false);
  });
});
