import { Request } from 'express'
import { schemaErrors } from '@test-helpers/validation'

import { getFormat } from './format'
import { getPageOptions, pagedFormatQuery } from './paging'

const PAGE_MESSAGE = 'Page must be an integer of at least 1.'
const LIMIT_MESSAGE = 'Limit must be an integer from 1 to 100.'

describe('paged format query', () => {
  it.each([
    {},
    { page: '2', limit: '100', format: 'listing' },
    { format: 'full' },
  ])('should pass %p', (query) => {
    expect(schemaErrors(pagedFormatQuery, query)).toEqual([])
  })

  it.each(['', '0', '-1', '1.5', 'abc', ['1', '2']])(
    'should report page %p',
    (page) => {
      expect(schemaErrors(pagedFormatQuery, { page })).toEqual([
        { field: 'page', message: PAGE_MESSAGE, value: page },
      ])
    }
  )

  it.each(['', '0', '101', '2.5', ['10', '20']])(
    'should report limit %p',
    (limit) => {
      expect(schemaErrors(pagedFormatQuery, { limit })).toEqual([
        { field: 'limit', message: LIMIT_MESSAGE, value: limit },
      ])
    }
  )

  it.each(['', 'short', ['listing', 'full']])(
    'should report format %p',
    (format) => {
      expect(schemaErrors(pagedFormatQuery, { format })).toEqual([
        {
          field: 'format',
          message: 'Valid formats: listing, full',
          value: format,
        },
      ])
    }
  )

  it('should read defaults from an empty query', () => {
    const req = { query: {} } as Request
    expect(getPageOptions(req)).toEqual({ page: 1, limit: 20 })
    expect(getFormat(req)).toEqual('full')
  })

  it('should read page and limit as numbers', () => {
    const req = { query: { page: '3', limit: '50' } } as unknown as Request
    expect(getPageOptions(req)).toEqual({ page: 3, limit: 50 })
  })
})
