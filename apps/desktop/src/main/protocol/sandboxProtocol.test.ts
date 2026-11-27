import { join } from 'node:path';
import { describe, expect, it } from 'vitest';
import { resolveSandboxFile, SANDBOX_CSP, SANDBOX_SCHEME, sandboxHeaders } from './sandboxPath';

const ROOT = '/app/out/sandbox';

describe('resolveSandboxFile', () => {
  it('hanya index.html dan assets/*.js runner di bawah root', () => {
    expect(SANDBOX_SCHEME).toBe('gerak-sandbox');
    expect(resolveSandboxFile('gerak-sandbox://runner/index.html', ROOT)).toBe(join(ROOT, 'index.html'));
    expect(resolveSandboxFile('gerak-sandbox://runner/assets/runner-AbC_12.js', ROOT)).toBe(join(ROOT, 'assets', 'runner-AbC_12.js'));
  });

  it.each([
    'gerak-sandbox://runner/../main/index.js',
    'gerak-sandbox://runner/%2e%2e/main/index.js',
    'gerak-sandbox://runner/assets/../../main/index.js',
    'gerak-sandbox://runner/assets/x.json',
    'gerak-sandbox://runner/secret.txt',
    'gerak-sandbox://lain/index.html',
    'gerak-asset://runner/index.html',
    'file:///etc/passwd',
    'bukan url',
  ])('menolak %s', (url) => {
    expect(resolveSandboxFile(url, ROOT)).toBeUndefined();
  });
});

describe('sandboxHeaders', () => {
  it('CSP runner persis, ACAO * untuk skrip modul dari dokumen opaque, tipe MIME sesuai', () => {
    expect(SANDBOX_CSP).toBe("default-src 'none'; script-src 'self' 'unsafe-eval' blob:; worker-src blob:; style-src 'unsafe-inline'");
    const html = sandboxHeaders('index.html');
    expect(html['content-security-policy']).toBe(SANDBOX_CSP);
    expect(html['content-type']).toBe('text/html; charset=utf-8');
    expect(sandboxHeaders('assets/runner-x.js')['content-type']).toBe('text/javascript; charset=utf-8');
    expect(sandboxHeaders('assets/runner-x.js')['access-control-allow-origin']).toBe('*');
  });
});
