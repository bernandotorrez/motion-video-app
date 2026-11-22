import js from '@eslint/js';
import globals from 'globals';
import i18next from 'eslint-plugin-i18next';
import jsxA11y from 'eslint-plugin-jsx-a11y';
import reactHooks from 'eslint-plugin-react-hooks';
import tseslint from 'typescript-eslint';
import { defineConfig } from 'eslint/config';

/**
 * Batas dependensi antar paket (docs/02 §3). Penting: di flat config, aturan `no-restricted-imports`
 * dari blok yang lebih akhir MENIMPA blok sebelumnya untuk file yang sama. Karena itu setiap area
 * memakai SATU aturan lengkap (paket internal + Electron + modul Node) lewat helper `area()`.
 */
const internal = (...allowed) => ({
  group: ['@gerak/*', ...allowed.map((name) => `!@gerak/${name}`)],
  message: `Area ini hanya boleh mengimpor: ${allowed.map((a) => `@gerak/${a}`).join(', ') || '(tidak ada paket internal)'}. Lihat docs/02-ARCHITECTURE.md §3.`,
});
const NODE_PATTERN = {
  group: ['node:*'],
  message: 'Kode ini berjalan di renderer/engine: tidak boleh memakai modul Node. Pakai IPC lewat window.gerak.',
};
const ELECTRON_PATH = { name: 'electron', message: 'Area ini tidak boleh bergantung pada Electron.' };

/** Satu area = aturan impor lengkap; file tes boleh memakai modul Node (fixture, dll.). */
function area(files, { allow, electron = false, node = false }) {
  const rule = (allowNode) => [
    'error',
    {
      patterns: [internal(...allow), ...(allowNode ? [] : [NODE_PATTERN])],
      paths: electron ? [] : [ELECTRON_PATH],
    },
  ];
  const tests = files.map((f) => f.replace(/\*\.\{ts,tsx\}$/, '*.test.{ts,tsx}'));
  return [
    { files, ignores: tests, rules: { 'no-restricted-imports': rule(node) } },
    { files: tests, rules: { 'no-restricted-imports': rule(true) } },
  ];
}

const boundaries = [
  ...area(['packages/scene-spec/**/*.{ts,tsx}'], { allow: [] }),
  ...area(['packages/themes/**/*.{ts,tsx}'], { allow: ['scene-spec'] }),
  ...area(['packages/ipc-contract/**/*.{ts,tsx}'], { allow: ['scene-spec'] }),
  ...area(['packages/engine/**/*.{ts,tsx}'], { allow: ['scene-spec', 'themes'] }),
  ...area(['packages/ui/**/*.{ts,tsx}'], { allow: [] }),
  ...area(['packages/ai/**/*.{ts,tsx}'], { allow: ['scene-spec', 'themes'], node: true }),
  ...area(['apps/desktop/src/shared/**/*.{ts,tsx}'], { allow: [] }),
  ...area(['apps/desktop/src/main/**/*.{ts,tsx}', 'apps/desktop/src/preload/**/*.{ts,tsx}'], {
    allow: ['ai', 'scene-spec', 'ipc-contract', 'themes'],
    electron: true,
    node: true,
  }),
  ...area(['apps/desktop/src/renderer/**/*.{ts,tsx}'], {
    allow: ['engine', 'ui', 'scene-spec', 'ipc-contract', 'themes'],
  }),
  ...area(['apps/desktop/src/render-runtime/**/*.{ts,tsx}'], {
    allow: ['engine', 'scene-spec', 'themes'],
  }),
];

export default defineConfig(
  {
    ignores: [
      '**/node_modules/**',
      '**/dist/**',
      '**/out/**',
      '**/release/**',
      '**/coverage/**',
      '**/.turbo/**',
      '**/playwright-report/**',
      '**/test-results/**',
      'design/**',
      'docs/**',
    ],
  },
  js.configs.recommended,
  tseslint.configs.recommended,
  {
    languageOptions: { globals: { ...globals.es2023 } },
    rules: {
      '@typescript-eslint/no-explicit-any': 'error',
      '@typescript-eslint/consistent-type-imports': 'error',
      '@typescript-eslint/ban-ts-comment': [
        'error',
        { 'ts-ignore': true, 'ts-expect-error': 'allow-with-description', minimumDescriptionLength: 10 },
      ],
    },
  },
  {
    files: ['**/*.mjs', '**/*.cjs', '**/*.config.*'],
    languageOptions: { globals: { ...globals.node } },
  },

  // ---- Batas paket ----
  ...boundaries,
  {
    files: ['apps/desktop/src/renderer/**/*.{ts,tsx}', 'apps/desktop/src/render-runtime/**/*.{ts,tsx}'],
    languageOptions: { globals: { ...globals.browser } },
  },

  // ---- Engine harus deterministik: visual = fungsi murni dari frame ----
  {
    files: ['packages/engine/**/*.{ts,tsx}'],
    // Harness uji visual bukan engine: boleh memakai rAF.
    ignores: ['**/*.test.{ts,tsx}', 'packages/engine/visual/**'],
    rules: {
      'no-restricted-properties': [
        'error',
        { object: 'Math', property: 'random', message: 'Pakai seededRandom(seed). Engine harus deterministik (CLAUDE.md).' },
        { object: 'Date', property: 'now', message: 'Waktu = nomor frame, bukan jam dinding.' },
        { object: 'performance', property: 'now', message: 'Waktu = nomor frame, bukan jam dinding.' },
      ],
      'no-restricted-globals': [
        'error',
        ...['requestAnimationFrame', 'cancelAnimationFrame', 'setTimeout', 'setInterval', 'setImmediate'].map((name) => ({
          name,
          message: 'Engine tidak boleh memakai timer/rAF; pemutar (preview) yang menggerakkan frame di luar engine.',
        })),
      ],
    },
  },

  // ---- Aksesibilitas & i18n untuk kode UI ----
  {
    files: ['apps/desktop/src/renderer/**/*.{ts,tsx}', 'packages/ui/**/*.{ts,tsx}'],
    ...jsxA11y.flatConfigs.strict,
  },
  {
    files: ['apps/desktop/src/renderer/**/*.{ts,tsx}', 'packages/ui/**/*.{ts,tsx}', 'packages/engine/**/*.{ts,tsx}'],
    ...reactHooks.configs.flat.recommended,
  },
  {
    files: ['apps/desktop/src/renderer/**/*.{ts,tsx}'],
    ignores: ['**/*.test.{ts,tsx}', '**/*.d.ts', '**/i18n/**'],
    ...i18next.configs['flat/recommended'],
    rules: {
      'i18next/no-literal-string': [
        'error',
        {
          mode: 'jsx-only',
          // Atribut berisi token/enum desain atau rute, bukan teks untuk pengguna. Teks pengguna di atribut
          // (aria-label, title, placeholder, alt) tetap dijaga oleh selector `no-restricted-syntax` di bawah.
          'jsx-attributes': {
            exclude: ['className', 'styleName', 'style', 'type', 'key', 'id', 'width', 'height', 'variant', 'size', 'placement', 'direction', 'selectionMode', 'orientation', 'slot', 'role', 'to', 'end', 'locale', 'data-testid', 'spellCheck', 'autoComplete', 'titleKey', 'milestone', 'd', 'shortcut'],
          },
        },
      ],
      // Jaring pengaman: plugin i18next melewatkan teks JSX pada arrow function dengan return langsung
      // (`const A = () => <p>Halo</p>`). Selector ini menangkap teks JSX berhuruf di mana pun.
      'no-restricted-syntax': [
        'error',
        {
          selector: 'JSXText[value=/[A-Za-z]{2}/]',
          message: 'Teks UI harus lewat i18n: gunakan t(\'kunci\') dari useTranslation (docs/05 §9).',
        },
        {
          selector:
            'JSXAttribute[name.name=/^(aria-label|aria-description|title|placeholder|alt)$/] > Literal[value=/[A-Za-z]{2}/]',
          message: 'Label aksesibel/placeholder/alt harus lewat i18n: gunakan t(\'kunci\') (docs/05 §9).',
        },
      ],
    },
  },
);
