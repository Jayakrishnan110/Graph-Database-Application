import 'dotenv/config';

/**
 * All configuration is read here once, so nothing else in the codebase touches
 * `process.env` directly. Missing database credentials are a hard failure —
 * the app has nothing useful to serve without them.
 */
const required = ['COGNODB_URI', 'COGNODB_USERNAME', 'COGNODB_PASSWORD'];

const missing = required.filter((key) => !process.env[key]);
if (missing.length) {
  console.error(
    `\n  Missing required environment variables: ${missing.join(', ')}\n` +
      `  Copy server/.env.example to server/.env and fill in your CognoDB credentials.\n`
  );
  process.exit(1);
}

const parseOrigins = (value) =>
  (value ?? '')
    .split(',')
    .map((origin) => origin.trim().replace(/\/$/, ''))
    .filter(Boolean);

export const config = {
  env: process.env.NODE_ENV ?? 'development',
  port: Number(process.env.PORT ?? 5000),
  clientOrigins: parseOrigins(process.env.CLIENT_URL ?? 'http://localhost:3000'),
  database: {
    uri: process.env.COGNODB_URI,
    username: process.env.COGNODB_USERNAME,
    password: process.env.COGNODB_PASSWORD,
    database: process.env.COGNODB_DATABASE || undefined,
    // The free tier is small; a modest pool avoids exhausting it.
    maxConnectionPoolSize: Number(process.env.COGNODB_POOL_SIZE ?? 20),
    connectionTimeoutMs: Number(process.env.COGNODB_CONNECTION_TIMEOUT_MS ?? 10000),
    maxTransactionRetryTimeMs: Number(process.env.COGNODB_TX_RETRY_MS ?? 4000)
  },
  // Upper bound the API accepts for variable-length traversals. Kept in one
  // place because the Cypher patterns hard-code the same ceiling.
  maxTraversalDepth: 5
};

export const isProduction = config.env === 'production';
