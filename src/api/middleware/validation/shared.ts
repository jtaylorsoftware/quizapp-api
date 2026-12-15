import { z } from 'zod'

/** A string of at least one character, with one message for any failure. */
export function nonEmptyString(error: string) {
  return z.string({ error }).min(1, { error })
}

/**
 * Reports only the first issue of `schema`, once, against the field itself (no index;
 * the error's value is the whole field). For v2's single-error checks. `error` replaces
 * the issue's message.
 *
 * Built as a preprocess into `schema`, so the OpenAPI documents show `schema`. The
 * preprocess's issue stops the pipe, so `schema` only parses values that pass.
 */
export function firstIssueOnly<T extends z.ZodType>(schema: T, error?: string) {
  return z.preprocess((value, ctx) => {
    const result = schema.safeParse(value)
    if (!result.success) {
      ctx.addIssue({
        code: 'custom',
        message: error ?? result.error.issues[0].message,
        input: value,
      })
    }
    return value
  }, schema)
}
