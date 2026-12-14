import { z } from 'zod'

import { SubmitResultRequest } from 'application/results/dto/result'
import {
  firstIssueOnly,
  nonEmptyString,
} from 'api/middleware/validation/shared'
import { QUESTION_TYPES } from 'api/middleware/validation/quiz'
import { checkFormat } from 'api/middleware/validation/format'
import { pagingQuery } from 'api/middleware/validation/paging'

const TYPE_MESSAGE = `Answer type must be one of: ${QUESTION_TYPES.join(', ')}`

// ---- v3: every problem, with the answer's index ----

const CHOICE_MESSAGE = 'Multiple-choice choice must be a non-negative integer'

// An unknown `type` fails with invalid_union, an answer that isn't an object with invalid_type
const answer = z.discriminatedUnion(
  'type',
  [
    z.object({
      type: z.literal('FillIn'),
      answer: nonEmptyString('Fill-in answer must be a non-empty string'),
    }),
    z.object({
      type: z.literal('MultipleChoice'),
      choice: z
        .int({ error: CHOICE_MESSAGE })
        .nonnegative({ error: CHOICE_MESSAGE }),
    }),
  ],
  {
    error: (issue) =>
      issue.code === 'invalid_union'
        ? TYPE_MESSAGE
        : 'Answer must be an object',
  }
)

export const checkAnswers = z
  .array(answer, { error: 'Answers must be an array' })
  .min(1, { error: 'Answers must have at least one value' })

// ---- v2: the first problem only, without an index ----

const CHOICE_V2 = 'Answer choice must be a number'

const answerV2 = z.discriminatedUnion(
  'type',
  [
    z.object({
      type: z.literal('FillIn'),
      answer: nonEmptyString('Answer text must not be empty'),
    }),
    z.object({
      type: z.literal('MultipleChoice'),
      choice: z.int({ error: CHOICE_V2 }).nonnegative({ error: CHOICE_V2 }),
    }),
  ],
  {
    error: (issue) =>
      issue.code === 'invalid_union' ? TYPE_MESSAGE : 'Invalid answer value',
  }
)

export const checkAnswersV2 = firstIssueOnly(
  z
    .array(answerV2, { error: 'Answers must be an array' })
    .min(1, { error: 'Answers must have at least one value' })
)

export const submitResultBody = z.object({
  answers: checkAnswers,
} satisfies Record<keyof SubmitResultRequest, z.ZodType>)

export const submitResultBodyV2 = z.object({ answers: checkAnswersV2 })

// ---- Query: a repeated parameter arrives as an array ----

const checkQuiz = z.string({
  error: (issue) =>
    issue.input === undefined
      ? 'Quiz id is required'
      : 'Quiz id must be a string',
})
const checkUser = z.string({ error: 'User id must be a string' }).optional()

export const submitResultQuery = z.object({ quiz: checkQuiz })

export const getResultsQueryV2 = z.object({
  format: checkFormat,
  quiz: checkQuiz,
  user: checkUser,
})

// Paging only applies without `user`, but is checked either way
export const getResultsQuery = getResultsQueryV2.extend(pagingQuery.shape)
