import neo4j from 'neo4j-driver';
import { config } from './env.js';
import { ApiError } from '../utils/ApiError.js';

/**
 * Single shared driver for the process.
 *
 * The Neo4j driver holds a connection pool internally, so it is created once and
 * reused. Sessions are cheap and are opened per query — never shared across
 * concurrent requests, because a session runs one query at a time.
 */
const driver = neo4j.driver(
  config.database.uri,
  neo4j.auth.basic(config.database.username, config.database.password),
  {
    maxConnectionPoolSize: config.database.maxConnectionPoolSize,
    connectionAcquisitionTimeout: config.database.connectionTimeoutMs,
    maxTransactionRetryTime: config.database.maxTransactionRetryTimeMs,
    disableLosslessIntegers: true // return JS numbers instead of Integer objects
  }
);

let connectivity = { ok: false, checkedAt: null, error: null };

export async function verifyConnectivity() {
  try {
    await driver.verifyConnectivity();
    connectivity = { ok: true, checkedAt: new Date().toISOString(), error: null };
  } catch (error) {
    connectivity = { ok: false, checkedAt: new Date().toISOString(), error: error.message };
  }
  return connectivity;
}

export function getConnectivity() {
  return connectivity;
}

const UNAVAILABLE_CODES = new Set([
  'ServiceUnavailable',
  'SessionExpired',
  'Neo.ClientError.Security.Unauthorized',
  'Neo.ClientError.Security.AuthenticationRateLimit',
  'Neo.TransientError.General.DatabaseUnavailable'
]);

function translateDriverError(error) {
  const code = error?.code ?? error?.constructor?.name;
  const isUnavailable =
    UNAVAILABLE_CODES.has(code) ||
    error?.name === 'Neo4jError' && /connect|unreachable|refused|timed out|ECONNRESET/i.test(error.message ?? '');

  if (isUnavailable) {
    connectivity = { ok: false, checkedAt: new Date().toISOString(), error: error.message };
    return ApiError.databaseUnavailable(error);
  }

  return ApiError.queryFailed(error);
}

/**
 * Runs a read query in a managed read transaction and returns the raw records.
 *
 * Every caller passes parameters as the second argument — Cypher is never built
 * by string concatenation anywhere in this codebase.
 */
export async function runRead(cypher, params = {}) {
  const session = driver.session({
    defaultAccessMode: neo4j.session.READ,
    database: config.database.database
  });
  try {
    const result = await session.executeRead((tx) => tx.run(cypher, params));
    return result.records;
  } catch (error) {
    throw translateDriverError(error);
  } finally {
    await session.close();
  }
}

/**
 * Runs a write query. Only the seed and clear scripts use this path; the HTTP
 * API is read-only by design.
 */
export async function runWrite(cypher, params = {}) {
  const session = driver.session({
    defaultAccessMode: neo4j.session.WRITE,
    database: config.database.database
  });
  try {
    const result = await session.executeWrite((tx) => tx.run(cypher, params));
    return result;
  } catch (error) {
    throw translateDriverError(error);
  } finally {
    await session.close();
  }
}

export async function closeDriver() {
  await driver.close();
}

export default driver;
