/**
 * Konfigurasi log yang bergantung mode. Di mode MCP stdout HANYA untuk JSON-RPC, jadi transport konsol selalu mati
 * (bukan hanya pada build terpaket) dan log ditulis ke berkas sendiri agar tidak berebut dengan Studio.
 */
export const logConsoleLevel = (o: { mcp: boolean; packaged: boolean }): false | 'debug' => (o.mcp || o.packaged ? false : 'debug');
export const logFileName = (o: { mcp: boolean }): string => (o.mcp ? 'mcp.log' : 'main.log');
