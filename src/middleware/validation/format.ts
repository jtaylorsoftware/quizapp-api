import { query } from 'express-validator'

/** Validates the optional `format` query parameter (`listing` or `full`). */
export const checkFormat = query('format', 'Valid formats: listing, full')
  .custom((format) => format === 'listing' || format === 'full')
  .optional()
