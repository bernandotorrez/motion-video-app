// @vitest-environment jsdom
import { describe, expect, it } from 'vitest';
import { sanitizeCodeSvg } from './sanitize';

describe('sanitizeCodeSvg (hasil kode tidak pernah masuk DOM utama tanpa DOMPurify)', () => {
  it('markup svg biasa dipertahankan', () => {
    const out = sanitizeCodeSvg('<polyline fill="none" stroke="#f00" points="0,0 10,10"/><circle r="4"/>');
    expect(out).toContain('<polyline');
    expect(out).toContain('<circle');
  });

  it.each([
    ['keluar dari svg lalu menyisipkan HTML', '</svg><div style="position:fixed;inset:0">x<a target="_blank" href="&#104;ttps://evil.example">Upgrade</a></div>'],
    ['style global', '<style>*{display:none}</style>'],
    ['penangan peristiwa', '<svg/onload=alert(1)><rect onclick="alert(1)"/>'],
    ['skrip', '<script>alert(1)</script>'],
    ['foreignObject', '<foreignObject><div>html</div></foreignObject>'],
    ['href luar', '<a href="https://evil.example"><rect/></a><image href="https://x/y.png"/>'],
  ])('%s → dibersihkan', (_name, dirty) => {
    const out = sanitizeCodeSvg(dirty);
    for (const bad of ['<div', '<style', 'onload', 'onclick', '<script', 'foreignObject', 'evil.example', 'https://x']) expect(out).not.toContain(bad);
  });
});
