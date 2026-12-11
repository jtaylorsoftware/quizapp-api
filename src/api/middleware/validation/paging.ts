import { Request } from 'express'
import { matchedData, query } from 'express-validator'

import { PageOptions } from 'application/common/paging'
import { MAX_PAGE_LIMIT } from 'persistence/common/paging'

/**
 * Validators for the optional `page` and `limit` query parameters of paged lists.
 * Read the validated values with {@link getPageOptions}.
 */
export const pagingValidators = [
  query('page', 'Page must be an integer of at least 1.')
    .optional()
    .isInt({ min: 1 })
    .toInt(),
  query('limit', `Limit must be an integer from 1 to ${MAX_PAGE_LIMIT}.`)
    .optional()
    .isInt({ min: 1, max: MAX_PAGE_LIMIT })
    .toInt(),
]

/**
 * Reads the `page` and `limit` query parameters validated by {@link pagingValidators}.
 */
export function getPageOptions(req: Request): PageOptions {
  const { page, limit } = matchedData(req, { locations: ['query'] })
  return { page, limit }
}
