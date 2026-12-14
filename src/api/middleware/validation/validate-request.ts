import { NextFunction, Request, Response } from 'express'
import { z } from 'zod'

import { formatErrorResponse } from 'api/common/error-response'
import { ValidationError } from 'application/common/errors'

/** A schema, or a function that builds one from the request (to compare with path params). */
export type SchemaSource = z.ZodType | ((req: Request) => z.ZodType)

export interface RequestSchemas {
  body?: SchemaSource
  query?: SchemaSource
}

/**
 * Validates the request's body, then its query. Responds 400 with every error in that
 * order or calls `next`. Never changes `req`.
 */
export function validateRequest(schemas: RequestSchemas) {
  return (req: Request, res: Response, next: NextFunction) => {
    const errors = [
      // A request without an object body (none, or a JSON array or primitive) reports
      // each required field as missing, instead of one error about the body's type
      ...check(schemas.body, req, isPlainObject(req.body) ? req.body : {}),
      ...check(schemas.query, req, req.query),
    ]
    if (errors.length > 0) {
      return res.status(400).json(formatErrorResponse(errors))
    }
    return next()
  }
}

function isPlainObject(value: unknown): value is Record<string, unknown> {
  return typeof value === 'object' && value !== null && !Array.isArray(value)
}

function check(
  source: SchemaSource | undefined,
  req: Request,
  input: unknown
): ValidationError[] {
  if (source === undefined) {
    return []
  }
  const schema = typeof source === 'function' ? source(req) : source
  const result = schema.safeParse(input)
  return result.success ? [] : toValidationErrors(result.error, input)
}

/**
 * Maps zod issues to API errors: `path[0]` is the field, a numeric `path[1]` the array
 * item's `index`, and `value` the input at the issue's path. Keeps the first issue per
 * path, so each value gets one error.
 */
export function toValidationErrors(
  error: z.ZodError,
  input: unknown
): ValidationError[] {
  const seen = new Set<string>()
  return error.issues.flatMap((issue) => {
    const key = JSON.stringify(issue.path)
    if (seen.has(key)) {
      return []
    }
    seen.add(key)
    const [field, index] = issue.path
    return {
      field: typeof field === 'string' ? field : null,
      index: typeof index === 'number' ? index : undefined,
      message: issue.message,
      value: issue.path.reduce<any>(
        (value, segment) => value?.[segment],
        input
      ),
    }
  })
}
