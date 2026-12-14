import { z } from 'zod'

/** A string of at least one character, with one message for any failure. */
export function nonEmptyString(error: string) {
  return z.string({ error }).min(1, { error })
}

/**
 * Reports only the first issue of `schema`, once, against the field itself (no index;
 * the error's value is the whole field). For v2's single-error checks. `error` replaces
 * the issue's message.
 */
export function firstIssueOnly(schema: z.ZodType, error?: string) {
  return z.unknown().superRefine((value, ctx) => {
    const result = schema.safeParse(value)
    if (!result.success) {
      ctx.addIssue({
        code: 'custom',
        message: error ?? result.error.issues[0].message,
      })
    }
  })
}
