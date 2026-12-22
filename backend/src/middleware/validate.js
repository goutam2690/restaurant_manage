import { ApiError } from '../utils/ApiError.js';

/**
 * Validates req.body / req.query / req.params with zod schemas.
 * Parsed values are stored on req.valid (Express 5 makes req.query read-only).
 */
export const validate = (schemas) => (req, _res, next) => {
  req.valid = req.valid || {};
  for (const key of ['body', 'query', 'params']) {
    if (!schemas[key]) continue;
    const result = schemas[key].safeParse(req[key] ?? {});
    if (!result.success) {
      const details = result.error.issues.map((i) => ({ field: i.path.join('.'), message: i.message }));
      throw ApiError.badRequest(details[0]?.message ? `${details[0].field ? details[0].field + ': ' : ''}${details[0].message}` : 'Validation failed', details);
    }
    req.valid[key] = result.data;
  }
  next();
};
