import { Prisma } from '@prisma/client';
import { ApiError } from '../utils/ApiError.js';
import { env } from '../config/env.js';

export const notFound = (req, _res, next) => next(ApiError.notFound(`Route not found: ${req.method} ${req.originalUrl}`));

// eslint-disable-next-line no-unused-vars
export const errorHandler = (err, req, res, _next) => {
  let status = err.statusCode || err.status || 500;
  let message = err.message || 'Internal server error';
  let details = err.details;

  if (err instanceof Prisma.PrismaClientKnownRequestError) {
    if (err.code === 'P2002') { status = 409; message = `A record with this ${[].concat(err.meta?.target || 'value').join(', ')} already exists`; }
    else if (err.code === 'P2025') { status = 404; message = 'Record not found'; }
    else if (err.code === 'P2003') { status = 409; message = 'This record is referenced by other data and cannot be changed'; }
    else { status = 400; message = 'Database request failed'; }
  } else if (err.type === 'entity.parse.failed') {
    status = 400; message = 'Malformed JSON body';
  } else if (err.code === 'LIMIT_FILE_SIZE') {
    status = 413; message = 'File is too large (max 5 MB)';
  }

  if (status >= 500) {
    console.error('[error]', req.method, req.originalUrl, err);
    if (env.isProd) message = 'Internal server error';
  }

  res.status(status).json({ success: false, message, ...(details ? { details } : {}) });
};

export { ApiError };
