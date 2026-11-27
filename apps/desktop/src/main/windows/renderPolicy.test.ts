import { describe, expect, it } from 'vitest';
import { isAllowedRenderRequest } from './renderPolicy';

describe('isAllowedRenderRequest', () => {
  it.each([
    'gerak-asset://p1/assets/kapal.svg',
    'file:///app/out/renderer/render-runtime/index.html',
    'file:///app/out/renderer/assets/render-abc.js',
    'data:image/png;base64,AAAA',
    'blob:null/1234',
  ])('mengizinkan %s', (url) => {
    expect(isAllowedRenderRequest(url)).toBe(true);
  });

  it.each([
    'https://example.com/x.png',
    'http://example.com/',
    'http://localhost:5173/render-runtime/index.html', // tanpa devOrigin: tetap diblokir
    'ws://localhost:5173/',
    'wss://evil.example/socket',
    'ftp://example.com/file',
    'chrome://gpu',
    'devtools://devtools/bundled/inspector.html',
    'javascript:alert(1)',
    'tidak-valid',
    '',
  ])('menolak %s', (url) => {
    expect(isAllowedRenderRequest(url)).toBe(false);
  });

  it('mode dev: hanya origin dev server yang diizinkan, bukan localhost lain', () => {
    expect(isAllowedRenderRequest('http://localhost:5173/render-runtime/index.html', 'http://localhost:5173')).toBe(true);
    expect(isAllowedRenderRequest('http://localhost:5173/@vite/client', 'http://localhost:5173')).toBe(true);
    expect(isAllowedRenderRequest('http://localhost:9999/', 'http://localhost:5173')).toBe(false);
    expect(isAllowedRenderRequest('https://localhost:5173/', 'http://localhost:5173')).toBe(false);
    expect(isAllowedRenderRequest('https://example.com/', 'http://localhost:5173')).toBe(false);
  });

  it('runner sandbox elemen code diizinkan, host sandbox lain tidak', () => {
    expect(isAllowedRenderRequest('gerak-sandbox://runner/index.html')).toBe(true);
    expect(isAllowedRenderRequest('gerak-sandbox://runner/assets/runner-x.js')).toBe(true);
    expect(isAllowedRenderRequest('gerak-sandbox://lain/x.js')).toBe(false);
  });
});
