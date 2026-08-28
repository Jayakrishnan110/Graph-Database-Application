import { ApiError } from '../utils/ApiError.js';
import { isProduction } from '../config/env.js';

/**
 * The single place an error becomes a response.
 *
 * Clients get a stable `code` they can branch on and a message safe to show a
 * non-technical user. Driver messages and stack traces are logged, never sent —
 * a `ServiceUnavailable` from the Bolt connection surfaces as
 * DATABASE_UNAVAILABLE, not as a raw Neo4j exception.
 */
// eslint-disable-next-line no-unused-vars -- Express identifies error middleware by arity
export function errorHandler(error, req, res, next) {
  const apiError =
    error instanceof ApiError
      ? error
      : new ApiError(500, 'INTERNAL_ERROR', 'Something went wrong while handling the request.', { cause: error });

  const logLine = `${req.method} ${req.originalUrl} -> ${apiError.status} ${apiError.code}`;
  if (apiError.status >= 500) {
    console.error(logLine, apiError.cause ?? apiError);
  } else {
    console.warn(logLine, apiError.message);
  }

  res.status(apiError.status).json({
    success: false,
    error: {
      code: apiError.code,
      message: apiError.message,
      ...(apiError.details ? { details: apiError.details } : {}),
      ...(isProduction ? {} : { debug: apiError.cause?.message })
    }
  });
}
