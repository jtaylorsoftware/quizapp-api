import { Request } from 'express'
import { query } from 'express-validator'
import { z } from 'zod'

import {
  DEFAULT_PAGE_LIMIT,
  MAX_PAGE_LIMIT,
  PageOptions,
} from 'application/common/paging'
import { formatParam } from 'api/middleware/validation/format'

const PAGE_MESSAGE = 'Page must be an integer of at least 1.'
const LIMIT_MESSAGE = `Limit must be an integer from 1 to ${MAX_PAGE_LIMIT}.`

/**
 * Validators for the optional `page` and `limit` query parameters of paged lists.
 * Read the validated values with {@link getPageOptions}.
 */
export const pagingValidators = [
  query('page', PAGE_MESSAGE).optional().isInt({ min: 1 }).toInt(),
  query('limit', LIMIT_MESSAGE)
    .optional()
    .isInt({ min: 1, max: MAX_PAGE_LIMIT })
    .toInt(),
]

/** The `page` and `limit` query parameters of paged lists, parsed to numbers and defaulted. */
export const pagingQuery = z.object({
  page: z.coerce
    .number({ error: PAGE_MESSAGE })
    .int({ error: PAGE_MESSAGE })
    .min(1, { error: PAGE_MESSAGE })
    .default(1),
  limit: z.coerce
    .number({ error: LIMIT_MESSAGE })
    .int({ error: LIMIT_MESSAGE })
    .min(1, { error: LIMIT_MESSAGE })
    .max(MAX_PAGE_LIMIT, { error: LIMIT_MESSAGE })
    .default(DEFAULT_PAGE_LIMIT),
})

/** Query of a paged list in listing or full format. */
export const pagedFormatQuery = pagingQuery.extend({ format: formatParam })

/**
 * `page` and `limit` as numbers, defaulted. Call only after `validateRequest` checked
 * `pagingQuery`.
 */
export function getPageOptions(req: Request): Required<PageOptions> {
  return pagingQuery.parse(req.query)
}
