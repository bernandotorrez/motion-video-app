/**
 * Perintah pemasangan server MCP yang DITAMPILKAN ke pengguna (aplikasi tidak menjalankannya): `claude mcp add --scope user gerak -- "<exe>" --mcp` (`--scope user`: tanpa itu Claude Code mendaftarkannya hanya untuk folder tempat perintah dijalankan, sedangkan skill berlaku di mana saja).
 * Kutip ganda di semua OS. Jalur yang tak bisa dikutip dengan aman ditolak (lebih baik galat jelas daripada perintah salah):
 * `"` dan baris baru di mana pun; di Windows juga `$`, `` ` `` dan `%` (diperluas PowerShell/cmd bahkan di dalam kutip).
 * Di macOS/Linux `\`, `$` dan `` ` `` di-escape dengan backslash.
 */
export function mcpAddCommand(exePath: string, platform: NodeJS.Platform, extraArgs: readonly string[] = []): string {
  const quote = (arg: string): string => {
    if (/["\r\n\0]/.test(arg)) throw new Error('Jalur berisi tanda kutip ganda atau baris baru dan tidak bisa dikutip dengan aman.');
    if (platform === 'win32') {
      if (/[$`%]/.test(arg)) throw new Error('Jalur berisi karakter ($, `, %) yang diperluas shell Windows; pasang aplikasi di folder lain atau tulis perintah secara manual.');
      return `"${arg}"`;
    }
    return `"${arg.replace(/[\\$`]/g, '\\$&')}"`;
  };
  return ['claude mcp add --scope user gerak --', quote(exePath), ...extraArgs.map(quote), '--mcp'].join(' ');
}
