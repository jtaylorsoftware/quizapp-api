import { z } from 'zod'

import { isValidExpiration } from 'domain/quizzes/quiz'
import {
  CreateQuizRequest,
  EditQuizRequest,
} from 'application/quizzes/dto/quiz'
import {
  firstIssueOnly,
  nonEmptyString,
} from 'api/middleware/validation/shared'
import { checkUsername } from 'api/middleware/validation/user'

export const QUESTION_TYPES = ['FillIn', 'MultipleChoice'] as const
export const MIN_ANSWER_COUNT = 2

// ---- Settings ----

export const checkTitle = nonEmptyString("Title can't be empty")
export const checkIsPublic = z.boolean({
  error: 'Public setting must be a boolean',
})
export const checkPublishResults = z.boolean({
  error: 'Publish results setting must be a boolean',
})
export const checkShowCorrectAnswers = z
  .boolean({ error: 'Show correct answers setting must be a boolean' })
  .optional()
export const checkAllowMultipleResponses = z
  .boolean({ error: 'Allow multiple responses setting must be a boolean' })
  .optional()

const FUTURE_MESSAGE =
  'Expiration must be an ISO-8601 date and time in the future'

/** A UTC date and time as `Date#toISOString` writes it, in the future. Stays a string. */
export const checkExpiration = z.iso
  .datetime({ error: FUTURE_MESSAGE })
  .refine((expiration) => isValidExpiration(new Date(expiration)), {
    error: FUTURE_MESSAGE,
  })

/**
 * An edit's expiration may be past, so a quiz that has expired can be edited without
 * changing it: the service checks that a changed expiration is in the future.
 */
export const checkEditExpiration = z.iso.datetime({
  error: 'Expiration must be an ISO-8601 date and time',
})

/** One error for the whole list, without an index. */
export const checkAllowedUsers = firstIssueOnly(
  z.array(checkUsername),
  'Allowed users must be an array of usernames'
).optional()

// ---- v3 questions: every problem, with the question's index ----

const INDEX_MESSAGE =
  'Multiple-choice correct answer must be the index of an answer'
const MC_ANSWERS_MESSAGE = `Multiple-choice answers must be an array of at least ${MIN_ANSWER_COUNT} answers`

// The path ends in [..., 'answers', j, 'text']: the message names the answer's index j
const answerTextMessage = (issue: { path?: PropertyKey[] }) =>
  `Answer at index ${String(issue.path?.at(-2))} must have non-empty text`

const answer = z.object(
  {
    text: z
      .string({ error: answerTextMessage })
      .min(1, { error: answerTextMessage }),
  },
  {
    error: (issue) =>
      `Answer at index ${String(issue.path?.at(-1))} must be an object`,
  }
)
const answerIndex = z
  .int({ error: INDEX_MESSAGE })
  .nonnegative({ error: INDEX_MESSAGE })
const questionText = nonEmptyString('Question text must be a non-empty string')

const fillInQuestion = z.object({
  type: z.literal('FillIn'),
  text: questionText,
  correctAnswer: nonEmptyString(
    'Fill-in correct answer must be a non-empty string'
  ),
})

// The range check needs answers and correctAnswer that are valid in themselves
const answerRangeInputs = z.object({
  answers: z.array(z.unknown()).min(MIN_ANSWER_COUNT),
  correctAnswer: answerIndex,
})

const multipleChoiceQuestion = z
  .object({
    type: z.literal('MultipleChoice'),
    text: questionText,
    answers: z
      .array(answer, { error: MC_ANSWERS_MESSAGE })
      .min(MIN_ANSWER_COUNT, { error: MC_ANSWERS_MESSAGE }),
    correctAnswer: answerIndex,
  })
  .refine((question) => question.correctAnswer < question.answers.length, {
    path: ['correctAnswer'],
    error: (issue) =>
      `Multiple-choice correct answer must be an answer index from 0 to ${(issue.input as { answers: unknown[] }).answers.length - 1}`,
    // Also when some answers are invalid: their errors don't cover the range
    when: ({ value }) => answerRangeInputs.safeParse(value).success,
  })

// An unknown `type` fails with invalid_union, a question that isn't an object with invalid_type
const question = z.discriminatedUnion(
  'type',
  [fillInQuestion, multipleChoiceQuestion],
  {
    error: (issue) =>
      issue.code === 'invalid_union'
        ? `Question type must be one of: ${QUESTION_TYPES.join(', ')}`
        : 'Question must be an object',
  }
)

export const checkQuestions = z
  .array(question, { error: 'Questions must be an array' })
  .min(1, { error: 'There must be at least one question' })

// ---- v2 questions: the first problem only, without an index ----

const EMPTY_ANSWER_V2 = 'One or more questions has empty answer text'
const FEW_ANSWERS_V2 = 'One or more questions has too few answers'
const RANGE_V2 = 'One or more question has an answer index that is out of range'
const questionTextV2 = nonEmptyString(
  'One or more questions has empty question text'
)

const fillInQuestionV2 = z.object({
  type: z.literal('FillIn'),
  text: questionTextV2,
  correctAnswer: nonEmptyString(EMPTY_ANSWER_V2),
})

const multipleChoiceQuestionV2 = z
  .object({
    type: z.literal('MultipleChoice'),
    text: questionTextV2,
    answers: z
      .array(
        z.object(
          { text: nonEmptyString(EMPTY_ANSWER_V2) },
          { error: EMPTY_ANSWER_V2 }
        ),
        { error: FEW_ANSWERS_V2 }
      )
      .min(MIN_ANSWER_COUNT, { error: FEW_ANSWERS_V2 }),
    correctAnswer: z.int({ error: RANGE_V2 }).nonnegative({ error: RANGE_V2 }),
  })
  .refine((question) => question.correctAnswer < question.answers.length, {
    path: ['correctAnswer'],
    error: RANGE_V2,
  })

export const checkQuestionsV2 = firstIssueOnly(
  z
    .array(
      z.discriminatedUnion(
        'type',
        [fillInQuestionV2, multipleChoiceQuestionV2],
        {
          error: (issue) =>
            issue.code === 'invalid_union'
              ? 'One or more questions has an invalid type'
              : 'Invalid question value',
        }
      ),
      { error: 'Questions must be an array' }
    )
    .min(1, { error: 'There must be at least one question' })
)

// ---- Bodies (keys in report order) ----

const createQuizFields = {
  title: checkTitle,
  isPublic: checkIsPublic,
  publishResults: checkPublishResults,
  showCorrectAnswers: checkShowCorrectAnswers,
  allowMultipleResponses: checkAllowMultipleResponses,
  expiration: checkExpiration,
  allowedUsers: checkAllowedUsers,
}

export const createQuizBody = z.object({
  ...createQuizFields,
  questions: checkQuestions,
} satisfies Record<keyof CreateQuizRequest, z.ZodType>)

export const createQuizBodyV2 = z.object({
  ...createQuizFields,
  questions: checkQuestionsV2,
})

// Fields the server sets, such as `user` and the dates, are left unchecked
const editQuizFields = {
  title: checkTitle,
  isPublic: checkIsPublic,
  publishResults: checkPublishResults,
  expiration: checkEditExpiration,
  allowedUsers: checkAllowedUsers,
}

const ID_MESSAGE = 'Quiz id in the body must match the id in the path'

/** An edit body whose quiz id is checked by `id`. Its error comes first. */
export const editQuizBodyWithId = <Id extends z.ZodType>(id: Id) =>
  z.object({
    id,
    ...editQuizFields,
    questions: checkQuestions,
  } satisfies Record<keyof EditQuizRequest | 'id', z.ZodType>)

export const editQuizBodyWithIdV2 = <Id extends z.ZodType>(_id: Id) =>
  z.object({
    _id,
    ...editQuizFields,
    questions: checkQuestionsV2,
  })

/** An edit body: its quiz id must equal the `:id` path parameter. */
export const editQuizBody = (quizId: string) =>
  editQuizBodyWithId(z.literal(quizId, { error: ID_MESSAGE }))

export const editQuizBodyV2 = (quizId: string) =>
  editQuizBodyWithIdV2(z.literal(quizId, { error: ID_MESSAGE }))
