import { existsSync } from 'node:fs';
import { fileURLToPath } from 'node:url';
import { Client } from '@modelcontextprotocol/client';
import { StdioClientTransport } from '@modelcontextprotocol/client/stdio';
import { describe, expect, it } from 'vitest';

// Runs the same file npm users get, so a broken build or bin path fails here first.
const entry = fileURLToPath(new URL('../dist/src/stdio.js', import.meta.url));

describe('npm entry point', () => {
  it('serves the tools over stdio', async () => {
    expect(existsSync(entry), 'Run `pnpm build` first (`pnpm test` does this for you)').toBe(true);

    const transport = new StdioClientTransport({ command: process.execPath, args: [entry] });
    const client = new Client({ name: 'resume-mcp-stdio-test', version: '1.0.0' });
    await client.connect(transport);
    try {
      const { tools } = await client.listTools();
      expect(tools).toHaveLength(6);
      const result = await client.callTool({ name: 'get_profile', arguments: {} });
      expect(result.structuredContent).toMatchObject({ name: expect.any(String) });
    } finally {
      await client.close();
    }
  });
});
