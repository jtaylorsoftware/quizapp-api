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

const stringToInt = (error: string) =>
  z.string({ error }).regex(z.regexes.integer, { error }).transform(Number)

/** The `page` and `limit` query parameters of paged lists, parsed to numbers and defaulted. */
export const pagingQuery = z.object({
  page: stringToInt(PAGE_MESSAGE)
    .pipe(z.int({ error: PAGE_MESSAGE }).min(1, { error: PAGE_MESSAGE }))
    .default(1),
  limit: stringToInt(LIMIT_MESSAGE)
    .pipe(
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
