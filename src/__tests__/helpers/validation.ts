import { z } from 'zod'

import { serializeError } from 'api/common/error-response'
import { toValidationErrors } from 'api/middleware/validation/validate-request'

/** The errors a 400 response would list for `input`: empty when `schema` accepts it. */
export function schemaErrors(schema: z.ZodType, input: unknown) {
  const result = schema.safeParse(input)
  return result.success
    ? []
    : toValidationErrors(result.error, input).map(serializeError)
}
