import { Request, Response } from 'express'
import { z } from 'zod'

import { RequestSchemas, validateRequest } from './validate-request'

function run(
  schemas: RequestSchemas,
  {
    body,
    params = {},
    query = {},
  }: Partial<Pick<Request, 'body' | 'params' | 'query'>>
) {
  const req = { body, params, query } as Request
  const res = {
    status: jest.fn().mockReturnThis(),
    json: jest.fn().mockReturnThis(),
  }
  const next = jest.fn()
  validateRequest(schemas)(req, res as unknown as Response, next)
  const errors = res.json.mock.calls[0]?.[0]?.errors ?? []
  return { req, res, next, errors }
}

const title = z.object({ title: z.string({ error: 'Title must be text' }) })

describe('validateRequest', () => {
  it('calls next when there are no errors', () => {
    const { res, next } = run({ body: title }, { body: { title: 'quiz' } })
    expect(next).toHaveBeenCalled()
    expect(res.status).not.toHaveBeenCalled()
  })

  it('reports a top-level field by name', () => {
    const { res, next } = run({ body: title }, { body: { title: 5 } })
    expect(next).not.toHaveBeenCalled()
    expect(res.status).toHaveBeenCalledWith(400)
    expect(res.json).toHaveBeenCalledWith({
      errors: [{ field: 'title', message: 'Title must be text', value: 5 }],
    })
  })

  it('reports an error in an array item against the array, with its index', () => {
    const schema = z.object({
      questions: z.array(
        z.object({ text: z.string({ error: 'Text must be a string' }) })
      ),
    })
    const { errors } = run(
      { body: schema },
      { body: { questions: [{ text: 'q' }, { text: 7 }, { text: 8 }] } }
    )
    expect(errors).toEqual([
      {
        field: 'questions',
        index: 1,
        message: 'Text must be a string',
        value: 7,
      },
      {
        field: 'questions',
        index: 2,
        message: 'Text must be a string',
        value: 8,
      },
    ])
  })

  it('uses the outermost index for nested array items', () => {
    const schema = z.object({
      questions: z.array(
        z.object({
          answers: z.array(z.string({ error: 'Answer must be a string' })),
        })
      ),
    })
    const { errors } = run(
      { body: schema },
      { body: { questions: [{ answers: ['a'] }, { answers: ['b', 3] }] } }
    )
    expect(errors).toEqual([
      {
        field: 'questions',
        index: 1,
        message: 'Answer must be a string',
        value: 3,
      },
    ])
  })

  it('reports an error on the whole array without an index', () => {
    const schema = z.object({
      questions: z.array(z.string()).min(1, { error: 'Too few' }),
    })
    const { errors } = run({ body: schema }, { body: { questions: [] } })
    expect(errors).toEqual([
      { field: 'questions', message: 'Too few', value: [] },
    ])
  })

  it('reports one error per value when several checks fail', () => {
    const schema = z.object({
      name: z
        .string()
        .min(5, { error: 'Too short' })
        .regex(/^[a-z]+$/, { error: 'Letters only' }),
    })
    const { errors } = run({ body: schema }, { body: { name: 'a!' } })
    expect(errors).toEqual([
      { field: 'name', message: 'Too short', value: 'a!' },
    ])
  })

  it('reports the fields of a missing body as missing', () => {
    const { errors } = run({ body: title }, { body: undefined })
    expect(errors).toEqual([
      { field: 'title', message: 'Title must be text', value: null },
    ])
  })

  it.each([[[]], [['title']], [null], ['quiz'], [5]])(
    'reports the fields of a non-object body (%j) as missing',
    (body) => {
      const { errors } = run({ body: title }, { body })
      expect(errors).toEqual([
        { field: 'title', message: 'Title must be text', value: null },
      ])
    }
  )

  it('reports body errors before query errors', () => {
    const query = z.object({ quiz: z.string({ error: 'Quiz id is required' }) })
    const { errors } = run({ body: title, query }, { body: {}, query: {} })
    expect(errors.map((error: { field: string }) => error.field)).toEqual([
      'title',
      'quiz',
    ])
  })

  it('builds a schema from the request', () => {
    const matchesPath = (req: Request) =>
      z.object({
        id: z.literal(req.params.id as string, { error: 'Wrong id' }),
      })
    expect(
      run({ body: matchesPath }, { body: { id: 'abc' }, params: { id: 'abc' } })
        .errors
    ).toEqual([])
    expect(
      run({ body: matchesPath }, { body: { id: 'def' }, params: { id: 'abc' } })
        .errors
    ).toEqual([{ field: 'id', message: 'Wrong id', value: 'def' }])
  })

  it('leaves the request unchanged', () => {
    const schema = z.object({ page: z.coerce.number().default(1) })
    const { req } = run(
      { body: title, query: schema },
      { body: { title: 'quiz', extra: true }, query: {} }
    )
    expect(req.body).toEqual({ title: 'quiz', extra: true })
    expect(req.query).toEqual({})
  })
})
