import { Request, Response } from 'express'
import { ContextRunner } from 'express-validator'
import { z } from 'zod'

import { serializeError } from 'api/common/error-response'
import resolveErrors from 'api/middleware/validation/resolve-errors'
import { toValidationErrors } from 'api/middleware/validation/validate-request'

/**
 * Runs validation chains on a request with the given body and path parameters, then
 * `resolveErrors`. Returns the errors `resolveErrors` would send in a 400 response
 * (empty if it calls `next`) and the mocks it was called with.
 */
export async function validate(
  reqBody: unknown,
  chains: ContextRunner[],
  params: Record<string, string> = {}
) {
  const req = { body: reqBody, params } as unknown as Request
  for (const chain of chains) {
    await chain.run(req)
  }
  const res = {
    status: jest.fn().mockReturnThis(),
    json: jest.fn().mockReturnThis(),
  }
  const next = jest.fn()
  resolveErrors(req, res as unknown as Response, next)
  const errors = res.json.mock.calls[0]?.[0]?.errors ?? []
  return { errors, res, next }
}

/** The errors a 400 response would list for `input`: empty when `schema` accepts it. */
export function schemaErrors(schema: z.ZodType, input: unknown) {
  const result = schema.safeParse(input)
  return result.success
    ? []
    : toValidationErrors(result.error, input).map(serializeError)
}
