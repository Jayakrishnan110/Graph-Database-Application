/**
 * Application-level error with a stable machine-readable code.
 *
 * The client only ever sees `code` and `message`; driver internals and stack
 * traces stay on the server.
 */
export class ApiError extends Error {
  constructor(status, code, message, { cause, details } = {}) {
    super(message);
    this.name = 'ApiError';
    this.status = status;
    this.code = code;
    this.details = details;
    if (cause) this.cause = cause;
  }

  static badRequest(message, details) {
    return new ApiError(400, 'INVALID_REQUEST', message, { details });
  }

  static notFound(message = 'The requested resource does not exist.') {
    return new ApiError(404, 'NOT_FOUND', message);
  }

  /**
   * A blocked origin is a configuration mistake, not a server fault. It is
   * reported as such so it cannot be mistaken for an outage.
   */
  static corsRejected(origin) {
    return new ApiError(
      403,
      'CORS_NOT_ALLOWED',
      `Origin ${origin} is not permitted. Add it to CLIENT_URL on the API.`
    );
  }

  static databaseUnavailable(cause) {
    return new ApiError(
      503,
      'DATABASE_UNAVAILABLE',
      'Supply-chain data is temporarily unavailable. The graph database could not be reached.',
      { cause }
    );
  }

  static queryFailed(cause) {
    return new ApiError(500, 'QUERY_FAILED', 'The supply-chain query could not be completed.', { cause });
  }
}
