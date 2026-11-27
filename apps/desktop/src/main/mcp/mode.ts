/** Mode MCP = biner dijalankan dengan argumen `--mcp` (spec saluran Claude Code §5.1). */
export const isMcpMode = (argv: readonly string[]): boolean => argv.includes('--mcp');
