import { createServer } from 'node:http';
import { afterEach, describe, expect, it, vi } from 'vitest';

import { createGracefulShutdown } from './gracefulShutdown.js';

describe('createGracefulShutdown', () => {
  afterEach(() => {
    process.exitCode = undefined;
    vi.restoreAllMocks();
  });

  it('closes the server and runs cleanup only once', async () => {
    vi.spyOn(console, 'info').mockImplementation(() => undefined);
    const server = createServer();
    await new Promise<void>((resolve) => server.listen(0, resolve));
    const cleanup = vi.fn(async () => undefined);
    const shutdown = createGracefulShutdown({ cleanup, server });

    const first = shutdown('SIGTERM');
    const second = shutdown('SIGINT');
    await Promise.all([first, second]);

    expect(first).toBe(second);
    expect(cleanup).toHaveBeenCalledOnce();
  });
});
