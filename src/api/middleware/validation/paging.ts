import { Request } from 'express'
import { z } from 'zod'

import {
  DEFAULT_PAGE_LIMIT,
  MAX_PAGE_LIMIT,
  PageOptions,
} from 'application/common/paging'
import { checkFormat } from 'api/middleware/validation/format'

const PAGE_MESSAGE = 'Page must be an integer of at least 1.'
const LIMIT_MESSAGE = `Limit must be an integer from 1 to ${MAX_PAGE_LIMIT}.`

/**
 * Turns a string of plain integer digits into a number and leaves anything else for the
 * integer check to reject. A preprocess, so the OpenAPI documents show the integer.
 */
const integerString = (value: unknown) =>
  typeof value === 'string' && z.regexes.integer.test(value)
    ? Number(value)
    : value

/** The `page` and `limit` query parameters of paged lists, parsed to numbers and defaulted. */
export const pagingQuery = z.object({
  page: z
    .preprocess(
      integerString,
      z.int({ error: PAGE_MESSAGE }).min(1, { error: PAGE_MESSAGE })
    )
    .default(1),
  limit: z
    .preprocess(
      integerString,
      z
        .int({ error: LIMIT_MESSAGE })
        .min(1, { error: LIMIT_MESSAGE })
        .max(MAX_PAGE_LIMIT, { error: LIMIT_MESSAGE })
    )
    .default(DEFAULT_PAGE_LIMIT),
})

/** Query of a paged list in listing or full format. */
export const pagedFormatQuery = pagingQuery.extend({ format: checkFormat })

/**
 * `page` and `limit` as numbers, defaulted. Call only after `validateRequest` checked
 * `pagingQuery`.
 */
export function getPageOptions(req: Request): Required<PageOptions> {
  return pagingQuery.parse(req.query)
}
