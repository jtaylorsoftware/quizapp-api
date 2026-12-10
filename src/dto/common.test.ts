import { withIdV2 } from './common'

describe('withIdV2', () => {
  it('renames id to _id and keeps the other fields', () => {
    const response = { id: 'abc', title: 'Quiz', results: ['r1'] }

    const converted = withIdV2(response)

    expect(converted).toEqual({ _id: 'abc', title: 'Quiz', results: ['r1'] })
    expect(converted).not.toHaveProperty('id')
  })
})
