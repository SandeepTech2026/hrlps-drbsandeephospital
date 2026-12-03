/**
 * An error that carries the HTTP status it should be answered with.
 * Thrown from inside database transactions so the transaction rolls back and
 * the controller can still return a precise 4xx response instead of a
 * generic 500.
 */
export class HttpError extends Error {
  constructor(
    public readonly status: number,
    message: string,
    public readonly code?: string
  ) {
    super(message);
    this.name = 'HttpError';
  }
}

export const isHttpError = (error: unknown): error is HttpError => error instanceof HttpError;
