import i18next, { type i18n, type Resource } from 'i18next';
import { initReactI18next } from 'react-i18next';
import en from './locales/en.json';
import id from './locales/id.json';

export const SUPPORTED_LOCALES = ['id', 'en'] as const;
export type Locale = (typeof SUPPORTED_LOCALES)[number];
/** Bahasa default produk (docs/01 NFR-9). Inggris dipakai sebagai cadangan bila kunci belum diterjemahkan. */
export const DEFAULT_LOCALE: Locale = 'id';
export const FALLBACK_LOCALE: Locale = 'en';

export const resources = {
  id: { translation: id },
  en: { translation: en },
} satisfies Resource;

/** Memilih bahasa UI dari daftar preferensi OS (`navigator.languages`); bahasa lain → default. */
export function detectLocale(languages: readonly string[]): Locale {
  for (const raw of languages) {
    const base = raw.toLowerCase().split(/[-_]/)[0];
    if (base === 'id' || base === 'in') return 'id'; // `in` = kode lama bahasa Indonesia
    if (base === 'en') return 'en';
  }
  return DEFAULT_LOCALE;
}

type Bundle = { [key: string]: string | Bundle };

function flattenKeys(bundle: Bundle, prefix = ''): string[] {
  return Object.entries(bundle).flatMap(([k, v]) =>
    typeof v === 'string' ? [`${prefix}${k}`] : flattenKeys(v, `${prefix}${k}.`),
  );
}

/**
 * Kunci yang ada di bahasa cadangan (EN) tetapi belum diterjemahkan ke `locale`. i18next sendiri tidak
 * memanggil handler "kunci hilang" bila cadangan berhasil menyelamatkan teksnya, jadi dideteksi di sini.
 */
export function findUntranslatedKeys(locale: Locale, source: Resource = resources): string[] {
  const bundle = (lng: string) => (source[lng]?.['translation'] ?? {}) as Bundle;
  if (locale === FALLBACK_LOCALE) return [];
  const have = new Set(flattenKeys(bundle(locale)));
  return flattenKeys(bundle(FALLBACK_LOCALE)).filter((key) => !have.has(key));
}

export interface CreateI18nOptions {
  resources?: Resource;
  /** Dipanggil untuk kunci yang belum diterjemahkan ke bahasa aktif (EN menyelamatkannya) atau tak ada di mana pun. */
  onMissingKey?: (key: string, locale: string) => void;
}

/** Membuat instance i18next terpisah (dipakai tes dan aplikasi). */
export async function createI18n(locale: Locale, options: CreateI18nOptions = {}): Promise<i18n> {
  const instance = i18next.createInstance();
  await instance.init({
    lng: locale,
    fallbackLng: FALLBACK_LOCALE,
    resources: options.resources ?? resources,
    interpolation: { escapeValue: false }, // React sudah meng-escape
    returnNull: false,
    saveMissing: options.onMissingKey !== undefined,
    missingKeyHandler: (lngs, _ns, key) => options.onMissingKey?.(key, lngs.join(',')),
  });
  for (const key of findUntranslatedKeys(locale, options.resources)) options.onMissingKey?.(key, locale);
  return instance;
}

/** Menyelaraskan `<html lang>` dengan bahasa aktif (pembaca layar memilih suara dari atribut ini). */
export function applyDocumentLang(instance: i18n, doc: { documentElement: { lang: string } }): void {
  const apply = (lng: string) => {
    doc.documentElement.lang = lng;
  };
  apply(instance.language);
  instance.on('languageChanged', apply);
}

/** Inisialisasi i18n aplikasi: deteksi bahasa OS, hubungkan ke React, set <html lang>. */
export async function initAppI18n(): Promise<i18n> {
  const instance = await createI18n(detectLocale(navigator.languages), {
    onMissingKey: import.meta.env.DEV
      ? (key, locale) => console.warn(`[i18n] kunci "${key}" belum ada untuk bahasa "${locale}"`)
      : undefined,
  });
  await instance.use(initReactI18next).init();
  applyDocumentLang(instance, document);
  return instance;
}
