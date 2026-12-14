import moment from 'moment'
import { z } from 'zod'
import {
  FillInQuestion,
  MultipleChoiceQuestion,
} from 'domain/quizzes/questiontypes'
import { schemaErrors } from '@test-helpers/validation'
import {
  checkAllowedUsers,
  checkEditExpiration,
  checkExpiration,
  checkIsPublic,
  checkPublishResults,
  checkQuestions,
  checkQuestionsV2,
  checkShowCorrectAnswers,
  checkTitle,
  editQuizBody,
  editQuizBodyV2,
} from './quiz'

const mcQuestion = (): MultipleChoiceQuestion => ({
  type: 'MultipleChoice',
  text: 'Question',
  correctAnswer: 0,
  answers: [{ text: 'One' }, { text: 'Two' }],
})

const fillInQuestion = (): FillInQuestion => ({
  type: 'FillIn',
  text: 'Question',
  correctAnswer: 'Answer',
})

/** The errors for a body holding only `field`, checked by `check`. */
const fieldErrors = (field: string, check: z.ZodType, value: unknown) =>
  schemaErrors(z.object({ [field]: check }), { [field]: value })

describe('quiz validators', () => {
  describe('checkQuestionsV2', () => {
    const run = (questions: unknown) =>
      fieldErrors('questions', checkQuestionsV2, questions)

    /** The one message reported for a list holding only `question`. */
    const messageFor = (question: unknown) => {
      const errors = run([question])
      expect(errors).toHaveLength(1)
      return errors[0].message
    }

    it('should pass valid questions', () => {
      expect(run([mcQuestion(), fillInQuestion()])).toEqual([])
    })

    it('should not write anything into the questions', () => {
      const questions = [mcQuestion()]
      run(questions)
      expect(questions).toEqual([mcQuestion()])
    })

    it.each([undefined, {}, 'questions'])(
      'should report non-array questions %p once',
      (questions) => {
        expect(run(questions)).toEqual([
          {
            field: 'questions',
            message: 'Questions must be an array',
            value: questions ?? null,
          },
        ])
      }
    )

    it('should report an empty array', () => {
      expect(run([])).toEqual([
        expect.objectContaining({
          message: 'There must be at least one question',
        }),
      ])
    })

    it.each([null, undefined, 'question', ['question']])(
      'should report a question that is not an object: %p',
      (question) => {
        expect(messageFor(question)).toEqual('Invalid question value')
      }
    )

    it.each([undefined, '', ['text'], 5])(
      'should report question text %p',
      (text) => {
        expect(messageFor({ ...mcQuestion(), text })).toEqual(
          'One or more questions has empty question text'
        )
      }
    )

    it.each([undefined, 'Essay', 5])(
      'should report question type %p',
      (type) => {
        expect(messageFor({ ...mcQuestion(), type })).toEqual(
          'One or more questions has an invalid type'
        )
      }
    )

    it('should report an invalid type before the text', () => {
      expect(messageFor({ type: 'Essay', text: '' })).toEqual(
        'One or more questions has an invalid type'
      )
    })

    it.each([undefined, '', ['Answer'], 5])(
      'should report FillIn correct answer %p',
      (correctAnswer) => {
        expect(messageFor({ ...fillInQuestion(), correctAnswer })).toEqual(
          'One or more questions has empty answer text'
        )
      }
    )

    it.each([undefined, [], [{ text: 'One' }], 'ab'])(
      'should report MC answers %p',
      (answers) => {
        expect(messageFor({ ...mcQuestion(), answers })).toEqual(
          'One or more questions has too few answers'
        )
      }
    )

    it.each([
      [[{ text: 'One' }, {}]],
      [[{ text: 'One' }, { text: '' }]],
      [[{ text: 'One' }, { text: ['Two'] }]],
      [[{ text: 'One' }, null]],
      [['One', 'Two']],
      [[{ text: '' }]],
    ])('should report MC answers with invalid text %p', (answers) => {
      expect(messageFor({ ...mcQuestion(), answers })).toEqual(
        'One or more questions has empty answer text'
      )
    })

    it.each([undefined, -1, 2, 0.5, '1', '1abc', true])(
      'should report MC correct answer %p',
      (correctAnswer) => {
        expect(messageFor({ ...mcQuestion(), correctAnswer })).toEqual(
          'One or more question has an answer index that is out of range'
        )
      }
    )

    it('should report only the first invalid question, without an index', () => {
      const errors = run([
        mcQuestion(),
        { ...mcQuestion(), text: '' },
        { ...fillInQuestion(), correctAnswer: '' },
      ])
      expect(errors).toHaveLength(1)
      expect(errors[0].field).toEqual('questions')
      expect(errors[0].index).toBeUndefined()
      expect(errors[0].message).toMatch('empty question text')
    })
  })

  describe('checkQuestions', () => {
    const run = (questions: unknown) =>
      fieldErrors('questions', checkQuestions, questions)

    it('should pass valid questions', () => {
      expect(run([mcQuestion(), fillInQuestion()])).toEqual([])
    })

    it.each([undefined, {}, 'questions'])(
      'should report non-array questions %p once',
      (questions) => {
        expect(run(questions)).toEqual([
          {
            field: 'questions',
            message: 'Questions must be an array',
            value: questions ?? null,
          },
        ])
      }
    )

    it('should not check the values of an object of questions', () => {
      expect(run({ 0: { text: '' } })).toHaveLength(1)
    })

    it('should report an empty array', () => {
      expect(run([])).toEqual([
        {
          field: 'questions',
          message: 'There must be at least one question',
          value: [],
        },
      ])
    })

    it('should report every invalid question with its index', () => {
      const errors = run([
        { ...mcQuestion(), text: '' },
        mcQuestion(),
        { ...fillInQuestion(), correctAnswer: 5 },
        null,
      ])
      expect(errors).toEqual(
        expect.arrayContaining([
          {
            field: 'questions',
            index: 0,
            message: 'Question text must be a non-empty string',
            value: '',
          },
          {
            field: 'questions',
            index: 2,
            message: 'Fill-in correct answer must be a non-empty string',
            value: 5,
          },
          {
            field: 'questions',
            index: 3,
            message: 'Question must be an object',
            value: null,
          },
        ])
      )
      expect(errors).toHaveLength(3)
    })

    it('should report every problem in one question', () => {
      const errors = run([
        {
          type: 'MultipleChoice',
          text: ['Question'],
          correctAnswer: 3,
          answers: [{ text: 'One' }, 'Two', { text: '' }],
        },
      ])
      expect(errors).toEqual([
        expect.objectContaining({
          index: 0,
          message: 'Question text must be a non-empty string',
        }),
        expect.objectContaining({
          index: 0,
          message: 'Answer at index 1 must be an object',
          value: 'Two',
        }),
        expect.objectContaining({
          index: 0,
          message: 'Answer at index 2 must have non-empty text',
          value: '',
        }),
        expect.objectContaining({
          index: 0,
          message:
            'Multiple-choice correct answer must be an answer index from 0 to 2',
          value: 3,
        }),
      ])
    })

    it('should report a missing type and skip the checks that depend on it', () => {
      const { type, ...untyped } = mcQuestion()
      expect(run([{ ...untyped, correctAnswer: -1 }])).toEqual([
        {
          field: 'questions',
          index: 0,
          message: 'Question type must be one of: FillIn, MultipleChoice',
          value: null,
        },
      ])
    })

    it('should report invalid MC answers once, without their items', () => {
      const errors = run([{ ...mcQuestion(), answers: 'ab' }])
      expect(errors).toEqual([
        expect.objectContaining({
          index: 0,
          message:
            'Multiple-choice answers must be an array of at least 2 answers',
        }),
      ])
    })

    it.each([-1, 0.5, '0'])(
      'should report MC correct answer %p when the answers are invalid',
      (correctAnswer) => {
        const errors = run([{ ...mcQuestion(), answers: [], correctAnswer }])
        expect(errors).toContainEqual(
          expect.objectContaining({
            message:
              'Multiple-choice correct answer must be the index of an answer',
            value: correctAnswer,
          })
        )
      }
    )

    it('should not check the answer range when the answers are too few', () => {
      const errors = run([
        { ...mcQuestion(), answers: [{ text: 'One' }], correctAnswer: 5 },
      ])
      expect(errors).toEqual([
        expect.objectContaining({
          message:
            'Multiple-choice answers must be an array of at least 2 answers',
        }),
      ])
    })

    it('should not write anything into the questions', () => {
      const { type, ...untyped } = mcQuestion()
      const questions = [untyped]
      run(questions)
      expect(questions).toEqual([untyped])
    })
  })

  describe('boolean settings', () => {
    it.each([
      ['isPublic', checkIsPublic],
      ['publishResults', checkPublishResults],
    ])('should accept only booleans for %s', (field, check) => {
      for (const value of [true, false]) {
        expect(fieldErrors(field, check, value)).toEqual([])
      }
      for (const value of ['true', 'false', 0, 1, [true], null, undefined]) {
        expect(fieldErrors(field, check, value)).toHaveLength(1)
      }
    })

    it('should allow optional settings to be left out', () => {
      expect(
        schemaErrors(
          z.object({ showCorrectAnswers: checkShowCorrectAnswers }),
          {}
        )
      ).toEqual([])
      for (const value of ['false', null]) {
        expect(
          fieldErrors('showCorrectAnswers', checkShowCorrectAnswers, value)
        ).toHaveLength(1)
      }
    })
  })

  describe('checkTitle', () => {
    it.each([undefined, '', ['title'], 5])(
      'should report title %p once',
      (title) => {
        expect(fieldErrors('title', checkTitle, title)).toHaveLength(1)
      }
    )

    it('should pass a title', () => {
      expect(fieldErrors('title', checkTitle, 'quiz')).toEqual([])
    })
  })

  describe('checkExpiration', () => {
    const future = () => moment().add(1, 'd')

    it('should pass an ISO-8601 date in the future', () => {
      expect(
        fieldErrors('expiration', checkExpiration, future().toISOString())
      ).toEqual([])
    })

    it.each([
      ['a past date', moment().subtract(1, 'd').toISOString()],
      ['a timestamp', future().valueOf()],
      ['an array', [future().toISOString()]],
      ['a non-date string', 'tomorrow'],
      ['a missing value', undefined],
    ])('should report %s once', (_name, expiration) => {
      expect(fieldErrors('expiration', checkExpiration, expiration)).toEqual([
        expect.objectContaining({
          message: 'Expiration must be an ISO-8601 date and time in the future',
        }),
      ])
    })
  })

  describe('checkEditExpiration', () => {
    it.each([
      ['a future date', moment().add(1, 'd').toISOString()],
      ['a past date', moment().subtract(1, 'd').toISOString()],
    ])('should pass %s', (_name, expiration) => {
      expect(
        fieldErrors('expiration', checkEditExpiration, expiration)
      ).toEqual([])
    })

    it.each([
      ['a timestamp', Date.now()],
      ['an array', [moment().toISOString()]],
      ['a non-date string', 'tomorrow'],
      ['a missing value', undefined],
    ])('should report %s once', (_name, expiration) => {
      expect(
        fieldErrors('expiration', checkEditExpiration, expiration)
      ).toHaveLength(1)
    })
  })

  describe.each([
    ['id', editQuizBody],
    ['_id', editQuizBodyV2],
  ])('body quiz id (%s)', (field, editBody) => {
    const id = 'abc123'
    const idErrors = (value: unknown) =>
      schemaErrors(editBody(id), { [field]: value }).filter(
        (error) => error.field === field
      )

    it('should pass an id equal to the path id', () => {
      expect(idErrors(id)).toEqual([])
    })

    it.each([
      ['a missing id', undefined],
      ['a different id', 'def456'],
      ['a non-string id', 123],
      ['an array', [id]],
    ])('should report %s once', (_name, value) => {
      expect(idErrors(value)).toEqual([
        expect.objectContaining({
          field,
          message: 'Quiz id in the body must match the id in the path',
        }),
      ])
    })

    it('should report the id first', () => {
      expect(schemaErrors(editBody(id), {})[0].field).toEqual(field)
    })
  })

  describe('checkAllowedUsers', () => {
    it('should pass a missing list or valid usernames', () => {
      expect(
        schemaErrors(z.object({ allowedUsers: checkAllowedUsers }), {})
      ).toEqual([])
      expect(fieldErrors('allowedUsers', checkAllowedUsers, [])).toEqual([])
      expect(
        fieldErrors('allowedUsers', checkAllowedUsers, ['student'])
      ).toEqual([])
    })

    it.each([null, 'student', ['abc'], [5], ['abc', 'de']])(
      'should report allowed users %p once, without an index',
      (allowedUsers) => {
        expect(
          fieldErrors('allowedUsers', checkAllowedUsers, allowedUsers)
        ).toEqual([
          {
            field: 'allowedUsers',
            message: 'Allowed users must be an array of usernames',
            value: allowedUsers,
          },
        ])
      }
    )
  })
})
