import type { Server } from 'node:http';

interface GracefulShutdownOptions {
  cleanup: () => Promise<void>;
  server: Server;
  timeoutMs?: number;
}

export const createGracefulShutdown = ({
  cleanup,
  server,
  timeoutMs = 10_000,
}: GracefulShutdownOptions) => {
  let shutdownPromise: Promise<void> | undefined;

  return (signal: NodeJS.Signals) => {
    if (shutdownPromise) return shutdownPromise;

    shutdownPromise = (async () => {
      console.info(`Received ${signal}; shutting down gracefully`);
      let timeout: NodeJS.Timeout | undefined;

      try {
        await Promise.race([
          new Promise<void>((resolve, reject) => {
            server.close((error) => (error ? reject(error) : resolve()));
          }),
          new Promise<never>((_, reject) => {
            timeout = setTimeout(() => reject(new Error('Graceful shutdown timed out')), timeoutMs);
            timeout.unref();
          }),
        ]);
      } catch (error) {
        process.exitCode = 1;
        server.closeAllConnections?.();
        console.error(error);
      } finally {
        if (timeout) clearTimeout(timeout);
        await cleanup();
      }
    })();

    return shutdownPromise;
  };
};
