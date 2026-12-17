import { Request } from 'express'
import { z } from 'zod'

/** The `format` query parameter: `listing` or `full`, `full` when missing. */
export const checkFormat = z
  .enum(['listing', 'full'], { error: 'Valid formats: listing, full' })
  .default('full')

/** A response format: listings, or full objects. */
export type Format = z.infer<typeof checkFormat>

export const formatQuery = z.object({ format: checkFormat })

/** The requested format, defaulted. Call only after `validateRequest` checked `format`. */
export function getFormat(req: Request) {
  return formatQuery.parse(req.query).format
}
