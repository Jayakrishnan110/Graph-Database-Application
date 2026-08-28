import app from './app.js';
import { config } from './config/env.js';
import { closeDriver, verifyConnectivity } from './config/database.js';

/**
 * The server starts even when the database is unreachable.
 *
 * A dead database should surface as a clear 503 from the API — with the UI
 * showing a retry state — rather than as a process that refuses to boot and a
 * frontend that only sees a connection reset.
 */
const status = await verifyConnectivity();
if (status.ok) {
  console.log(`  CognoDB connection verified (${config.database.uri})`);
} else {
  console.warn(`  CognoDB unreachable at startup: ${status.error}`);
  console.warn('  The API will start and report DATABASE_UNAVAILABLE until it recovers.');
}

const server = app.listen(config.port, () => {
  console.log(`  SupplyGraph API listening on http://localhost:${config.port}`);
  console.log(`  Allowed origins: ${config.clientOrigins.join(', ')}`);
});

const shutdown = async (signal) => {
  console.log(`\n  ${signal} received — shutting down.`);
  server.close(async () => {
    await closeDriver();
    process.exit(0);
  });
  // Do not let a hung connection hold the process open forever.
  setTimeout(() => process.exit(1), 10_000).unref();
};

process.on('SIGINT', () => shutdown('SIGINT'));
process.on('SIGTERM', () => shutdown('SIGTERM'));
