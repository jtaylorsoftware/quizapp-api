import { FillInAnswer, MultipleChoiceAnswer } from 'domain/results/answertypes'
import { schemaErrors } from '@test-helpers/validation'

import {
  getResultsQuery,
  submitResultBody,
  submitResultBodyV2,
  submitResultQuery,
} from './result'

const fillInAnswer = (): FillInAnswer => ({ type: 'FillIn', answer: 'Answer' })
const mcAnswer = (): MultipleChoiceAnswer => ({
  type: 'MultipleChoice',
  choice: 0,
})

describe('result (answer) validators', () => {
  describe('checkAnswersV2', () => {
    const run = (answers: unknown) =>
      schemaErrors(submitResultBodyV2, { answers })

    /** The one message reported for a list holding only `answer`. */
    const messageFor = (answer: unknown) => {
      const errors = run([answer])
      expect(errors).toHaveLength(1)
      return errors[0].message
    }

    it('should pass valid answers', () => {
      expect(run([mcAnswer(), fillInAnswer()])).toEqual([])
    })

    it('should report a missing array once', () => {
      expect(schemaErrors(submitResultBodyV2, {})).toEqual([
        { field: 'answers', message: 'Answers must be an array', value: null },
      ])
    })

    it.each([{}, 'answers'])('should report non-array value %p', (answers) => {
      expect(run(answers)).toEqual([
        expect.objectContaining({ message: 'Answers must be an array' }),
      ])
    })

    it('should report an empty array', () => {
      expect(run([])).toEqual([
        expect.objectContaining({
          message: 'Answers must have at least one value',
        }),
      ])
    })

    it.each([null, undefined, [], 'answer'])(
      'should report an answer that is not an object: %p',
      (answer) => {
        expect(messageFor(answer)).toEqual('Invalid answer value')
      }
    )

    it.each([undefined, 'Essay'])('should report answer type %p', (type) => {
      expect(messageFor({ ...mcAnswer(), type })).toEqual(
        'Answer type must be one of: FillIn, MultipleChoice'
      )
    })

    it('should not write a type into an answer', () => {
      const answer = { choice: 0 }
      run([answer])
      expect(answer).toEqual({ choice: 0 })
    })

    it.each([undefined, '', 5, ['Answer']])(
      'should report FillIn answer %p',
      (answer) => {
        expect(messageFor({ ...fillInAnswer(), answer })).toEqual(
          'Answer text must not be empty'
        )
      }
    )

    it.each([undefined, -1, 0.5, 'str', '0'])(
      'should report MC choice %p',
      (choice) => {
        expect(messageFor({ ...mcAnswer(), choice })).toEqual(
          'Answer choice must be a number'
        )
      }
    )

    it('should report only the first invalid answer, without an index', () => {
      const errors = run([mcAnswer(), { choice: -1 }, { type: 'FillIn' }])
      expect(errors).toHaveLength(1)
      expect(errors[0].field).toEqual('answers')
      expect(errors[0].index).toBeUndefined()
    })
  })

  describe('checkAnswers', () => {
    const run = (answers: unknown) =>
      schemaErrors(submitResultBody, { answers })

    it('should pass valid answers', () => {
      expect(run([mcAnswer(), fillInAnswer()])).toEqual([])
    })

    it.each([undefined, {}, 'answers'])(
      'should report non-array answers %p once',
      (answers) => {
        expect(run(answers)).toEqual([
          {
            field: 'answers',
            message: 'Answers must be an array',
            value: answers ?? null,
          },
        ])
      }
    )

    it('should report an empty array', () => {
      expect(run([])).toEqual([
        {
          field: 'answers',
          message: 'Answers must have at least one value',
          value: [],
        },
      ])
    })

    it('should report every invalid answer with its index', () => {
      const errors = run([
        mcAnswer(),
        { type: 'MultipleChoice', choice: '1' },
        { type: 'FillIn', answer: 5 },
        { choice: 0 },
        [],
      ])
      expect(errors).toEqual(
        expect.arrayContaining([
          {
            field: 'answers',
            index: 1,
            message: 'Multiple-choice choice must be a non-negative integer',
            value: '1',
          },
          {
            field: 'answers',
            index: 2,
            message: 'Fill-in answer must be a non-empty string',
            value: 5,
          },
          {
            field: 'answers',
            index: 3,
            message: 'Answer type must be one of: FillIn, MultipleChoice',
            value: null,
          },
          {
            field: 'answers',
            index: 4,
            message: 'Answer must be an object',
            value: [],
          },
        ])
      )
      expect(errors).toHaveLength(4)
    })
  })

  describe('result queries', () => {
    it('should require a quiz id', () => {
      expect(schemaErrors(submitResultQuery, {})).toEqual([
        { field: 'quiz', message: 'Quiz id is required', value: null },
      ])
    })

    it('should report a repeated quiz id', () => {
      expect(schemaErrors(submitResultQuery, { quiz: ['a', 'b'] })).toEqual([
        {
          field: 'quiz',
          message: 'Quiz id must be a string',
          value: ['a', 'b'],
        },
      ])
    })

    it('should report a repeated user id', () => {
      expect(
        schemaErrors(getResultsQuery, { quiz: 'a', user: ['b', 'c'] })
      ).toEqual([
        {
          field: 'user',
          message: 'User id must be a string',
          value: ['b', 'c'],
        },
      ])
    })

    it('should default the format and paging of a results query', () => {
      expect(getResultsQuery.parse({ quiz: 'a' })).toEqual({
        quiz: 'a',
        format: 'full',
        page: 1,
        limit: 20,
      })
    })
  })
})
