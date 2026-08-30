import { Request, Response, NextFunction } from 'express';

export function errorHandler(
  err: any,
  req: Request,
  res: Response,
  next: NextFunction
) {
  console.error('[CentralErrorHandler] Caught unhandled exception:', err);

  const statusCode = err.status || 500;
  const errorCode = err.code || 'INTERNAL_SERVER_ERROR';

  return res.status(statusCode).json({
    error: err.message || 'An unexpected error occurred in the gateway layer.',
    code: errorCode,
    details: process.env.NODE_ENV !== 'production' ? err.stack : undefined
  });
}

