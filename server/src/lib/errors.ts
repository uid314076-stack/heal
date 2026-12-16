/**
 * An error whose message and HTTP status are safe to return to the client.
 * Unexpected errors are handled separately by the central error handler.
 */
export class AppError extends Error {
  readonly status: number;
  readonly code: string;
  readonly fields?: Record<string, string>;

  constructor(
    status: number,
    code: string,
    message: string,
    fields?: Record<string, string>,
  ) {
    super(message);
    this.name = 'AppError';
    this.status = status;
    this.code = code;
    this.fields = fields;
  }
}

export function validationError(fields: Record<string, string>): AppError {
  return new AppError(
    400,
    'VALIDATION_ERROR',
    'Please check the submitted fields.',
    fields,
  );
}
