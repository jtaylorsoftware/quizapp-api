import { toResponseV2 } from './dto'

describe('toResponseV2', () => {
  it('renames id to _id and keeps the other fields', () => {
    const response = { id: 'abc', title: 'Quiz', results: ['r1'] }

    const converted = toResponseV2(response)

    expect(converted).toEqual({ _id: 'abc', title: 'Quiz', results: ['r1'] })
    expect(converted).not.toHaveProperty('id')
  })

  it('renames createdAt to date', () => {
    const response = { id: 'abc', createdAt: '2026-01-01T00:00:00.000Z' }

    const converted = toResponseV2(response)

    expect(converted).toEqual({ _id: 'abc', date: '2026-01-01T00:00:00.000Z' })
    expect(converted).not.toHaveProperty('createdAt')
  })
})
