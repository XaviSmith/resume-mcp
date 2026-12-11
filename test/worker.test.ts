import { describe, expect, it } from 'vitest';
import worker from '../src/worker.js';
import { connect } from './helpers.js';

describe('Worker entry point', () => {
  it('describes itself at /', async () => {
    const response = await worker.fetch(new Request('https://resume.test/'));
    expect(response.status).toBe(200);
    const body = (await response.json()) as { mcp: string; connect: string };
    expect(body.mcp).toBe('https://resume.test/mcp');
    expect(body.connect).toContain('claude mcp add --transport http');
  });

  it('returns 404 for other paths', async () => {
    const response = await worker.fetch(new Request('https://resume.test/admin'));
    expect(response.status).toBe(404);
  });

  it('answers CORS preflight on /mcp', async () => {
    const response = await worker.fetch(
      new Request('https://resume.test/mcp', {
        method: 'OPTIONS',
        headers: { Origin: 'https://example.com', 'Access-Control-Request-Method': 'POST' },
      }),
    );
    expect(response.status).toBe(204);
    expect(response.headers.get('access-control-allow-origin')).toBe('*');
  });

  it('serves MCP at /mcp with CORS headers, for both protocol eras', async () => {
    for (const era of ['legacy', 'auto'] as const) {
      let lastResponse: Response | undefined;
      const session = await connect(era, async (request) => {
        lastResponse = await worker.fetch(request);
        return lastResponse;
      });
      const result = await session.client.callTool({ name: 'get_profile', arguments: {} });
      expect(result.structuredContent).toMatchObject({ name: expect.any(String) });
      expect(lastResponse?.headers.get('access-control-allow-origin')).toBe('*');
      await session.close();
    }
  });
});
