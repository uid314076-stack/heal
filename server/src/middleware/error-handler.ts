import type { NextFunction, Request, Response } from 'express';
import { AppError } from '../lib/errors.js';

export function notFoundHandler(_req: Request, res: Response): void {
  res.status(404).json({ error: { code: 'NOT_FOUND', message: 'Not found' } });
}

/**
 * Central error handler. AppError messages are safe for clients; unexpected
 * 5xx details are hidden in production and stack traces are never returned.
 */
export function errorHandler(
  error: unknown,
  _req: Request,
  res: Response,
  _next: NextFunction,
): void {
  const nodeEnv = process.env.NODE_ENV ?? 'development';
  const err = error as {
    status?: unknown;
    statusCode?: unknown;
    type?: unknown;
    message?: unknown;
  };

  let status = 500;
  let code = 'INTERNAL_ERROR';
  let message = 'Internal server error';
  let fields: Record<string, string> | undefined;

  if (error instanceof AppError) {
    status = error.status;
    code = error.code;
    message = error.message;
    fields = error.fields;
  } else {
    const candidate =
      typeof err.status === 'number'
        ? err.status
        : typeof err.statusCode === 'number'
          ? err.statusCode
          : undefined;

    if (candidate !== undefined && candidate >= 400 && candidate < 500) {
      status = candidate;
      code = err.type === 'entity.parse.failed' ? 'INVALID_JSON' : 'BAD_REQUEST';
      message =
        err.type === 'entity.parse.failed'
          ? 'Request body contains invalid JSON.'
          : typeof err.message === 'string'
            ? err.message
            : 'Bad request';
    }
  }

  if (status >= 500 && nodeEnv !== 'test') {
    console.error(error);
  }

  if (nodeEnv === 'production' && status >= 500) {
    message = 'Internal server error';
  }

  res.status(status).json({
    error: {
      code,
      message,
      ...(fields ? { fields } : {}),
    },
  });
}
