import type { ErrorRequestHandler, RequestHandler } from 'express';
import { AppError } from '@/shared/errors/AppError';

export const notFoundHandler: RequestHandler = (_req, res) => {
  res.status(404).json({ success: false, error: { code: 'NOT_FOUND', message: 'Not found' } });
};

/** One place for errors: clients get a safe message and a request id, never internals. */
export const errorHandler: ErrorRequestHandler = (err, req, res, _next) => {
  if (err instanceof AppError) {
    res.status(err.statusCode).json({
      success: false,
      error: { code: err.code, message: err.message, request_id: req.id },
    });
    return;
  }
  req.log.error({ err }, 'Unhandled error');
  res.status(500).json({
    success: false,
    error: { code: 'INTERNAL_ERROR', message: 'Something went wrong', request_id: req.id },
  });
};
