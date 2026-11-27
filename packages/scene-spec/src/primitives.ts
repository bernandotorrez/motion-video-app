import { z } from 'zod';

/** Versi skema dokumen. Naikkan SETIAP kali skema berubah, lengkap dengan migrasi + fixture (docs/03 aturan emas). */
export const SPEC_VERSION = 3 as const;

export const MAX_DURATION_SEC = 600;
export const MAX_FPS = 60;
export const MAX_FRAMES = MAX_DURATION_SEC * MAX_FPS;

/** Id elemen/adegan: dipakai juga sebagai selector `@id` pada patch, jadi dilarang berisi `/` atau `@`. */
export const Id = z
  .string()
  .regex(/^[A-Za-z0-9_-]{1,40}$/, 'ID hanya boleh huruf, angka, _ dan -, maksimal 40 karakter')
  .describe('ID pendek unik: huruf, angka, _ atau -, maksimal 40 karakter (tanpa spasi, / atau @)');

/** `#RRGGBB`, `#RRGGBBAA`, atau token tema seperti `$accent`. */
export const Color = z
  .string()
  .regex(
    /^(#[0-9A-Fa-f]{6}([0-9A-Fa-f]{2})?|\$[a-z][a-z0-9-]*)$/,
    'Warna harus #RRGGBB, #RRGGBBAA, atau token tema seperti $accent',
  )
  .describe('Warna: #RRGGBB, #RRGGBBAA, atau token tema berawalan $ (mis. $accent, $ink)');

/** Token tema (`$display`, `$body`) atau nama font dari Brand Kit. */
export const FontRef = z.string().min(1).max(80);

export const Frame = z.number().int().min(0).max(MAX_FRAMES);
export const Unit = z.number().min(0).max(1);
export const Coord = z.number().min(-5000).max(5000);
export const Size = z.number().min(0).max(5000);
export const Vec2 = z.tuple([Coord, Coord]);
export const Vec3 = z.tuple([Coord, Coord, Coord]);

/** Path aset relatif proyek (`audio/vo/a.mp3`) atau pustaka bawaan (`lib:sfx/pop`); tanpa traversal. */
export const AssetPath = z
  .string()
  .min(1)
  .max(300)
  .regex(/^(lib:)?[A-Za-z0-9._\-/]+$/, 'Path aset hanya boleh huruf, angka, . _ - dan /')
  .refine((p) => !p.split('/').includes('..') && !p.startsWith('/'), 'Path aset tidak boleh memuat .. atau diawali /');

export const Iso = z.iso.datetime();
