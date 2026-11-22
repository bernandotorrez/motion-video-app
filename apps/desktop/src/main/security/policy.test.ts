import { describe, expect, it } from 'vitest';
import { buildCsp } from '../../shared/csp';
import { isAllowedExternalUrl, isAppNavigation } from './policy';

describe('isAllowedExternalUrl', () => {
  it('mengizinkan https biasa', () => {
    expect(isAllowedExternalUrl('https://lynk.id/gerakstudio/pro')).toBe(true);
  });
  it.each([
    'http://contoh.com',
    'file:///etc/passwd',
    'javascript:alert(1)',
    'data:text/html,<script>1</script>',
    'ms-msdt:/id PCWDiagnostic',
    'https://user:pass@contoh.com',
    'bukan url',
    '',
  ])('menolak %s', (raw) => {
    expect(isAllowedExternalUrl(raw)).toBe(false);
  });
});

describe('isAppNavigation', () => {
  const ctx = { appFileRoot: '/app/out/renderer', devOrigin: 'http://localhost:5173' };
  it('mengizinkan file di dalam folder renderer', () => {
    expect(isAppNavigation('file:///app/out/renderer/renderer/index.html', ctx)).toBe(true);
  });
  it('menolak file di luar folder renderer dan traversal', () => {
    expect(isAppNavigation('file:///etc/passwd', ctx)).toBe(false);
    expect(isAppNavigation('file:///app/out/renderer-lain/x.html', ctx)).toBe(false);
    expect(isAppNavigation('file:///app/out/renderer/../main/index.js', ctx)).toBe(false);
  });
  it('mengizinkan origin dev server hanya bila diset', () => {
    expect(isAppNavigation('http://localhost:5173/renderer/index.html', ctx)).toBe(true);
    expect(isAppNavigation('http://localhost:5173/', { appFileRoot: '/app/out/renderer' })).toBe(false);
    expect(isAppNavigation('https://contoh.com', ctx)).toBe(false);
  });
});

describe('buildCsp', () => {
  it('produksi: script hanya dari self, tanpa unsafe-inline di script-src, tanpa koneksi eksternal', () => {
    const csp = buildCsp({ dev: false });
    expect(csp).toContain("script-src 'self';");
    expect(csp).not.toMatch(/script-src[^;]*unsafe-inline/);
    expect(csp).toContain("connect-src 'self' gerak-asset:");
    expect(csp).toContain("object-src 'none'");
    expect(csp).not.toMatch(/https?:\/\//);
  });
  it('dev: mengizinkan inline script dan websocket localhost untuk HMR', () => {
    const csp = buildCsp({ dev: true });
    expect(csp).toMatch(/script-src[^;]*unsafe-inline/);
    expect(csp).toContain('ws://localhost:*');
  });
});
