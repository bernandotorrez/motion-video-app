import { describe, expect, it } from 'vitest';
import { isMcpMode } from './mode';

describe('isMcpMode', () => {
  it('true hanya bila argumen persis --mcp ada', () => {
    expect(isMcpMode(['/app/Gerak Studio', '--mcp'])).toBe(true);
    expect(isMcpMode(['electron', '.', '--user-data-dir=/tmp/x', '--mcp'])).toBe(true);
    expect(isMcpMode(['/app/Gerak Studio'])).toBe(false);
    expect(isMcpMode(['x', '--mcpx'])).toBe(false);
    expect(isMcpMode(['x', '--no-mcp'])).toBe(false);
    expect(isMcpMode([])).toBe(false);
  });
});
