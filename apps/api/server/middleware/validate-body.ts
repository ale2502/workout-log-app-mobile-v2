import type { RequestHandler } from 'express';
import type { ZodType } from 'zod';

// Checks req.body against a zod schema before the route handler runs.
// On failure it answers 400 with the API's standard error shape and the
// handler never runs. On success it replaces req.body with the parsed value,
// so the handler only sees fields the schema declares (unknown keys are dropped).
export function validateBody<T>(schema: ZodType<T>): RequestHandler {
  return (req, res, next) => {
    const result = schema.safeParse(req.body);

    if (!result.success) {
      const issues = result.error.issues.map((issue) => ({
        path: issue.path.join('.'),
        message: issue.message,
      }));
      const first = issues[0];

      res.status(400).json({
        error: {
          code: 'VALIDATION_ERROR',
          message: first.path ? `${first.path}: ${first.message}` : first.message,
          issues,
        },
      });
      return;
    }

    req.body = result.data;
    next();
  };
}
