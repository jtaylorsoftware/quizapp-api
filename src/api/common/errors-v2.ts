import { Request, Response } from 'express'

import {
  RejectedRequestError,
  ValidationError,
} from 'application/common/errors'

type ErrorClass = abstract new (...args: any[]) => Error

/**
 * v2 only: wraps a current handler so the errors it throws are sent as v2 sent them.
 * Each status in `statuses` lists the error classes it is sent for. A
 * {@link RejectedRequestError}'s errors are sent as the service made them, without
 * `serializeError`'s null `field` and `value`; any other listed error is sent with no
 * body. Errors not listed go on to `error-handler.ts`. `toErrorsV2`, if given, rewrites a
 * {@link RejectedRequestError}'s errors before they're sent, for a body v2 sent differently;
 * it gets the request too, for values the error doesn't carry.
 *
 * @example
 * submitResultV2 = withErrorsV2((req, res) => this.submitResult(req, res), {
 *   400: [ExpiredError, ConflictError, DomainValidationError],
 * })
 */
export function withErrorsV2<Req extends Request, Res extends Response>(
  handler: (req: Req, res: Res) => Promise<unknown>,
  statuses: Record<number, ErrorClass[]>,
  toErrorsV2: (
    err: RejectedRequestError,
    req: Req
  ) => readonly ValidationError[] = (err) => err.errors
) {
  return async (req: Req, res: Res) => {
    try {
      return await handler(req, res)
    } catch (err) {
      for (const [status, classes] of Object.entries(statuses)) {
        if (classes.some((errorClass) => err instanceof errorClass)) {
          return err instanceof RejectedRequestError
            ? res.status(Number(status)).json({ errors: toErrorsV2(err, req) })
            : res.status(Number(status)).end()
        }
      }
      throw err
    }
  }
}
