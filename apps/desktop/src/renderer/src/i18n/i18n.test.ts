import { describe, expect, it, vi } from 'vitest';
import { formatNumber, formatRelative } from './format';
import { applyDocumentLang, createI18n, detectLocale, findUntranslatedKeys, resources } from './index';

const flatten = (obj: Record<string, unknown>, prefix = ''): string[] =>
  Object.entries(obj).flatMap(([k, v]) =>
    typeof v === 'object' && v !== null
      ? flatten(v as Record<string, unknown>, `${prefix}${k}.`)
      : [`${prefix}${k}`],
  );

describe('detectLocale', () => {
  it.each([
    [['id-ID'], 'id'],
    [['in'], 'id'],
    [['en-US', 'id'], 'en'],
    [['fr-FR', 'id-ID'], 'id'],
    [['ja-JP'], 'id'], // bahasa tak didukung → default Indonesia
    [[], 'id'],
  ])('%j → %s', (langs, expected) => {
    expect(detectLocale(langs)).toBe(expected);
  });
});

describe('createI18n', () => {
  it('menerjemahkan sesuai bahasa aktif', async () => {
    expect((await createI18n('id')).t('app.ready')).toBe('Fondasi aplikasi siap.');
    expect((await createI18n('en')).t('app.ready')).toBe('App foundation is ready.');
  });

  it('kunci hilang di bahasa aktif → jatuh ke EN dan memberi peringatan', async () => {
    const onMissingKey = vi.fn();
    const instance = await createI18n('id', {
      onMissingKey,
      resources: {
        id: { translation: { sapaan: 'Halo' } },
        en: { translation: { sapaan: 'Hello', hanyaEn: 'English only' } },
      },
    });
    expect(instance.t('hanyaEn')).toBe('English only');
    expect(onMissingKey).toHaveBeenCalledWith('hanyaEn', 'id');
  });

  it('bahasa lengkap tidak menghasilkan peringatan', async () => {
    const onMissingKey = vi.fn();
    await createI18n('id', { onMissingKey });
    await createI18n('en', { onMissingKey });
    expect(onMissingKey).not.toHaveBeenCalled();
    expect(findUntranslatedKeys('id')).toEqual([]);
  });

  it('kunci yang tidak ada di mana pun menampilkan kuncinya (tidak crash)', async () => {
    expect((await createI18n('en')).t('tidak.ada')).toBe('tidak.ada');
  });

  it('mengubah bahasa memperbarui atribut lang dokumen', async () => {
    const doc = { documentElement: { lang: '' } };
    const instance = await createI18n('id');
    applyDocumentLang(instance, doc);
    expect(doc.documentElement.lang).toBe('id');
    await instance.changeLanguage('en');
    expect(doc.documentElement.lang).toBe('en');
  });

  it('id dan en memiliki himpunan kunci yang sama', () => {
    const id = flatten(resources.id.translation).sort();
    expect(flatten(resources.en.translation).sort()).toEqual(id);
  });
});

describe('format', () => {
  it('angka mengikuti bahasa', () => {
    expect(formatNumber(2073600, 'id')).toBe('2.073.600');
    expect(formatNumber(2073600, 'en')).toBe('2,073,600');
  });
  it('waktu relatif', () => {
    const now = new Date('2026-11-22T10:00:00Z');
    expect(formatRelative(new Date('2026-11-22T09:58:00Z'), now, 'id')).toBe('2 menit yang lalu');
    expect(formatRelative(new Date('2026-11-22T09:58:00Z'), now, 'en')).toBe('2 minutes ago');
    expect(formatRelative(new Date('2026-11-21T10:00:00Z'), now, 'id')).toBe('kemarin');
  });
});
