import { describe, expect, it } from 'vitest';
import { mcpAddCommand } from './command';

describe('mcpAddCommand', () => {
  it('jalur dikutip persis: spasi dan non-ASCII di macOS, Windows dan Linux', () => {
    expect(mcpAddCommand('/Applications/Gerak Studio.app/Contents/MacOS/Gerak Studio', 'darwin')).toBe('claude mcp add --scope user gerak -- "/Applications/Gerak Studio.app/Contents/MacOS/Gerak Studio" --mcp');
    expect(mcpAddCommand('C:\\Program Files\\Gerak Studio\\Gerak Studio.exe', 'win32')).toBe('claude mcp add --scope user gerak -- "C:\\Program Files\\Gerak Studio\\Gerak Studio.exe" --mcp');
    expect(mcpAddCommand('/home/aku/Aplikasi Ñandú/gerak', 'linux')).toBe('claude mcp add --scope user gerak -- "/home/aku/Aplikasi Ñandú/gerak" --mcp');
  });

  it('jalur berisi tanda kutip ganda atau baris baru ditolak', () => {
    expect(() => mcpAddCommand('/tmp/a"b/gerak', 'linux')).toThrow();
    expect(() => mcpAddCommand('C:\\a"b\\g.exe', 'win32')).toThrow();
    expect(() => mcpAddCommand('/tmp/a\nb/gerak', 'darwin')).toThrow();
  });

  it('POSIX: $, backtick dan \\ di dalam kutip ganda di-escape agar tidak diperluas shell', () => {
    expect(mcpAddCommand('/opt/$HOME/`x`/g', 'linux')).toBe('claude mcp add --scope user gerak -- "/opt/\\$HOME/\\`x\\`/g" --mcp');
    expect(mcpAddCommand('/opt/a\\b/g', 'darwin')).toBe('claude mcp add --scope user gerak -- "/opt/a\\\\b/g" --mcp');
  });

  it('Windows: karakter yang diperluas cmd/PowerShell di dalam kutip ($, `, %) ditolak', () => {
    for (const p of ['C:\\$x\\g.exe', 'C:\\a`b\\g.exe', 'C:\\%TEMP%\\g.exe']) expect(() => mcpAddCommand(p, 'win32')).toThrow();
  });

  it('argumen tambahan (mode pengembangan: folder app) dikutip dengan aturan yang sama, sebelum --mcp', () => {
    expect(mcpAddCommand('/opt/electron/Electron', 'darwin', ['/Users/aku/Proyek Gerak/apps/desktop'])).toBe('claude mcp add --scope user gerak -- "/opt/electron/Electron" "/Users/aku/Proyek Gerak/apps/desktop" --mcp');
  });
});
