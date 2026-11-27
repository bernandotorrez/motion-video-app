import { describe, expect, it } from 'vitest';
import { logConsoleLevel, logFileName } from './logConfig';

describe('logConfig', () => {
  it('mode MCP: konsol SELALU mati (stdout hanya untuk JSON-RPC), walau bukan build terpaket', () => {
    expect(logConsoleLevel({ mcp: true, packaged: false })).toBe(false);
    expect(logConsoleLevel({ mcp: true, packaged: true })).toBe(false);
  });
  it('mode GUI: konsol debug saat pengembangan, mati saat terpaket', () => {
    expect(logConsoleLevel({ mcp: false, packaged: false })).toBe('debug');
    expect(logConsoleLevel({ mcp: false, packaged: true })).toBe(false);
  });
  it('MCP menulis ke berkas log sendiri agar tidak berebut dengan Studio', () => {
    expect(logFileName({ mcp: true })).toBe('mcp.log');
    expect(logFileName({ mcp: false })).toBe('main.log');
  });
});
