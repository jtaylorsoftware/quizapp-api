import { Request } from 'express'
import { query } from 'express-validator'
import { z } from 'zod'

/** Validates the optional `format` query parameter (`listing` or `full`). */
export const checkFormat = query('format', 'Valid formats: listing, full')
  .custom((format) => format === 'listing' || format === 'full')
  .optional()

/** The `format` query parameter: `listing` or `full`, `full` when missing. */
export const formatParam = z
  .enum(['listing', 'full'], { error: 'Valid formats: listing, full' })
  .default('full')

export const formatQuery = z.object({ format: formatParam })

/** The requested format, defaulted. Call only after `validateRequest` checked `format`. */
export function getFormat(req: Request) {
  return formatQuery.parse(req.query).format
}
