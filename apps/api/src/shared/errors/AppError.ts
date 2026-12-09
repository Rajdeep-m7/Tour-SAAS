/**
 * An error the caller is allowed to see: an HTTP status, a stable code and a safe message.
 * Anything that is not an AppError becomes a generic 500 in the error handler.
 */
export class AppError extends Error {
  constructor(
    readonly statusCode: number,
    readonly code: string,
    message: string,
  ) {
    super(message);
    this.name = 'AppError';
  }

  static badRequest(message: string, code = 'BAD_REQUEST'): AppError {
    return new AppError(400, code, message);
  }
  static unauthorized(message = 'Please sign in', code = 'UNAUTHORIZED'): AppError {
    return new AppError(401, code, message);
  }
  static forbidden(message = 'You do not have access to this', code = 'FORBIDDEN'): AppError {
    return new AppError(403, code, message);
  }
  static notFound(message = 'Not found', code = 'NOT_FOUND'): AppError {
    return new AppError(404, code, message);
  }
  static conflict(message: string, code = 'CONFLICT'): AppError {
    return new AppError(409, code, message);
  }
  static tooManyRequests(message: string, code = 'TOO_MANY_REQUESTS'): AppError {
    return new AppError(429, code, message);
  }
}
