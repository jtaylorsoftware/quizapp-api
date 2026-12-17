import { OpenAPIRegistry, ResponseConfig } from '@asteasolutions/zod-to-openapi'

import { openapi, z } from 'api/openapi/zod'
import {
  authenticated,
  badRequest,
  DateTime,
  errorCases,
  errors,
  forbidden,
  formatError,
  limitError,
  forVersion,
  generalError,
  idParams,
  invalidIdError,
  IdResponse,
  json,
  jsonBody,
  notFound,
  Id,
  pageOf,
  schemaFor,
  unauthorized,
  versionPath,
  schemaV2,
} from 'api/openapi/common'
import {
  getResultsQueryV2,
  submitResultBody,
  submitResultBodyV2,
  submitResultQueryV2,
} from 'api/middleware/validation/result'
import { pagedFormatQuery } from 'api/middleware/validation/paging'
import { formatQuery } from 'api/middleware/validation/format'
import { Page } from 'application/common/paging'
import {
  GradedAnswerDto,
  QuizResultsResponseV2,
  ResultListingResponse,
  ResultListingResponseV2,
  ResultResponse,
  ResultResponseV2,
} from 'application/results/dto/result'

// ---- Responses ----

const isCorrect = z.boolean().optional().openapi({
  description: 'Whether the answer is correct.',
})

const GradedMultipleChoiceAnswer = z
  .object({
    type: z.literal('MultipleChoice'),
    choice: z.int().openapi({ description: 'The index of the chosen answer.' }),
    correctAnswer: z.int().optional().openapi({
      description:
        'The index of the correct answer. Present only if the quiz shows correct answers.',
    }),
    isCorrect,
  })
  .openapi('GradedMultipleChoiceAnswer', {
    description: 'A graded answer to a multiple-choice question.',
  })

const GradedFillInAnswer = z
  .object({
    type: z.literal('FillIn'),
    answer: z.string().openapi({ description: 'The text answered.' }),
    correctAnswer: z.string().optional().openapi({
      description:
        'The correct answer. Present only if the quiz shows correct answers.',
    }),
    isCorrect,
  })
  .openapi('GradedFillInAnswer', {
    description: 'A graded answer to a fill-in-the-blank question.',
  })

const GradedAnswer = schemaFor<GradedAnswerDto>()(
  z
    .discriminatedUnion('type', [
      GradedMultipleChoiceAnswer,
      GradedFillInAnswer,
    ])
    .openapi('GradedAnswer', { description: 'A graded answer to a question.' })
)

export const ResultListing = schemaFor<ResultListingResponse>()(
  z
    .object({
      id: Id,
      createdAt: DateTime,
      user: Id.openapi({
        description: 'The id of the user who submitted the result.',
      }),
      quiz: Id.openapi({ description: 'The id of the quiz.' }),
      quizOwner: Id.openapi({
        description: 'The id of the quiz owner.',
      }),
      score: z.number().optional().openapi({
        description:
          "The score, from 0 to 1. Left out when the quiz's results aren't published to the viewer.",
      }),
      username: z.string().openapi({
        description: 'The username of the user who submitted the result.',
      }),
      quizTitle: z.string(),
      ownerUsername: z.string().openapi({
        description: 'The username of the quiz owner.',
      }),
    })
    .openapi('ResultListing', {
      description: 'A quiz result without its graded answers.',
    })
)

export const Result = schemaFor<ResultResponse>()(
  ResultListing.extend({
    answers: z.array(GradedAnswer).optional().openapi({
      description:
        "The graded answers, in question order. Left out when the quiz's results aren't published to the viewer.",
    }),
  }).openapi('Result', {
    description: 'A quiz result with its graded answers.',
  })
)

export const ResultListingV2 = schemaFor<ResultListingResponseV2>()(
  schemaV2(ResultListing).openapi('ResultListing', {
    description: 'A quiz result without its graded answers.',
  })
)

export const ResultV2 = schemaFor<ResultResponseV2>()(
  schemaV2(Result).openapi('Result', {
    description: 'A quiz result with its graded answers.',
  })
)

const QuizResultsV2 = schemaFor<QuizResultsResponseV2>()(
  z
    .object({
      results: z.union([z.array(ResultV2), z.array(ResultListingV2)]),
    })
    .openapi('QuizResults', {
      description: 'All results for a quiz in the requested format.',
    })
)

/** A page of full results or of listings, as the requested format picks. */
export const ResultPage = schemaFor<
  Page<ResultResponse> | Page<ResultListingResponse>
>()(
  z.union([
    pageOf(Result, 'Results').openapi('ResultPage'),
    pageOf(ResultListing, 'Results').openapi('ResultListingPage'),
  ])
)

// ---- Requests ----

// The ids in v2's queries, described. Both queries share the same `quiz` schema
const quizId = openapi(submitResultQueryV2.shape.quiz, {
  param: { description: "The quiz's id." },
})
const userId = openapi(getResultsQueryV2.shape.user, {
  param: {
    description:
      "The id of the user whose result to get. Without it, gets all of the quiz's results.",
  },
})

// The path of one user's result for a quiz
const quizResultParams = idParams.extend({
  userId: openapi(Id, {
    param: { description: 'The id of the user whose result to get.' },
  }),
})

// ---- Paths ----

export function registerResultPaths(
  registry: OpenAPIRegistry,
  version: number
) {
  const schemas = forVersion(version, {
    2: { submit: submitResultBodyV2 },
    3: { submit: submitResultBody },
  })!

  const quizError = {
    field: 'quiz',
    message: 'Quiz id is required',
    value: null,
  }

  // A negative choice: v3 reports the answer's index, v2 one error for the whole
  // answers field, with it as the value. v2 also reports a missing quiz id
  const submitErrors = forVersion(version, {
    2: [
      {
        field: 'answers',
        message: 'Answer choice must be a number',
        value: [{ type: 'MultipleChoice', choice: -1 }],
      },
      quizError,
    ],
    3: [
      {
        field: 'answers',
        index: 0,
        message: 'Multiple-choice choice must be a non-negative integer',
        value: -1,
      },
    ],
  })!

  // v2 only: replaced by the /quizzes/{id}/results paths in v3
  if (version < 3) {
    registry.registerPath({
      method: 'get',
      path: versionPath(version, '/results/'),
      tags: ['results'],
      summary: "Gets a quiz's results, or one user's result for a quiz.",
      description:
        "All results for a quiz need the signed-in user to own the quiz. One user's result needs them to own the quiz or to have submitted the result.",
      security: authenticated,
      request: {
        query: getResultsQueryV2.extend({ quiz: quizId, user: userId }),
      },
      responses: {
        200: json(
          "Without `user`, all of the quiz's results in `results`. With `user`, that user's result.",
          z.union([QuizResultsV2, ResultV2, ResultListingV2])
        ),
        400: badRequest(version, {
          queryIds: ['quiz', 'user'],
          example: [quizError],
        }),
        401: unauthorized,
        403: errorCases(
          'Without `user`, the user does not own the quiz. With `user`, the user neither owns the quiz nor submitted the result.',
          {
            quiz: {
              summary: 'Without `user`',
              errors: [
                generalError(
                  'You do not have permission to view these results'
                ),
              ],
            },
            result: {
              summary: 'With `user`',
              errors: [
                generalError('You do not have permission to view this result'),
              ],
            },
          }
        ),
        404: errorCases(
          `Without \`user\`, the quiz doesn't exist. With \`user\`, the user has no result for the quiz, which includes a quiz that doesn't exist.`,
          {
            quiz: {
              summary: 'Without `user`',
              errors: [generalError('Quiz could not be found')],
            },
            result: {
              summary: 'With `user`',
              errors: [generalError('Result could not be found')],
            },
          }
        ),
      },
    })
  }

  if (version >= 3) {
    registry.registerPath({
      method: 'get',
      path: versionPath(version, '/quizzes/{id}/results'),
      tags: ['quizzes', 'results'],
      summary: "Gets a page of a quiz's results.",
      description: 'The signed-in user must own the quiz.',
      security: authenticated,
      request: { params: idParams, query: pagedFormatQuery },
      responses: {
        200: json(
          "A page of the quiz's results in the requested format.",
          ResultPage
        ),
        400: badRequest(version, { example: [limitError] }),
        401: unauthorized,
        403: forbidden(
          'The user does not own the quiz.',
          'You do not have permission to view these results',
          { anyRole: true }
        ),
        404: notFound('quiz', 'Quiz could not be found', {
          version,
          pathId: true,
        }),
      },
    })

    registry.registerPath({
      method: 'get',
      path: versionPath(version, '/quizzes/{id}/results/{userId}'),
      tags: ['quizzes', 'results'],
      summary: "Gets one user's result for a quiz.",
      description:
        'The signed-in user must own the quiz or have submitted the result.',
      security: authenticated,
      request: { params: quizResultParams, query: formatQuery },
      responses: {
        200: json(
          "The user's result in the requested format.",
          z.union([Result, ResultListing])
        ),
        400: badRequest(version, { example: [formatError] }),
        401: unauthorized,
        403: forbidden(
          'The user neither owns the quiz nor submitted the result.',
          'You do not have permission to view this result',
          { anyRole: true }
        ),
        404: errorCases(
          "The user has no result for the quiz, which includes a quiz that doesn't exist. Or a path id is not a valid id.",
          {
            missing: {
              summary: 'No result',
              errors: [generalError('Result could not be found')],
            },
            invalidId: {
              summary: 'Not a valid id',
              errors: [invalidIdError],
            },
          }
        ),
      },
    })
  }

  registry.registerPath({
    method: 'post',
    ...forVersion(version, {
      2: {
        path: versionPath(version, '/results/'),
        tags: ['results'],
      },
      3: {
        path: versionPath(version, '/quizzes/{id}/results'),
        tags: ['quizzes', 'results'],
      },
    })!,
    summary: 'Submits answers to a quiz for grading.',
    description:
      'A user may respond to a quiz once, unless it allows multiple responses.',
    security: authenticated,
    request: {
      ...(version < 3
        ? { query: submitResultQueryV2.extend({ quiz: quizId }) }
        : { params: idParams }),
      body: jsonBody(
        openapi(schemas.submit, 'SubmitResultRequest', {
          description: 'One answer per quiz question, in question order.',
        })
      ),
    },
    responses: {
      200: json('The id of the created result.', IdResponse),
      401: unauthorized,
      403: forbidden(
        'The quiz is private and the user is not one of its allowedUsers.',
        'You do not have permission to answer this quiz',
        { anyRole: true }
      ),
      404: notFound('quiz', 'Quiz could not be found', {
        version,
        pathId: version >= 3,
      }),
      ...forVersion<Record<number, ResponseConfig>>(version, {
        2: {
          400: badRequest(version, {
            queryIds: ['quiz'],
            example: submitErrors,
            also: "Or the quiz has expired, the answers don't fit the quiz's questions, or the user has already responded.",
          }),
        },
        3: {
          400: badRequest(version, {
            example: submitErrors,
          }),
          409: errors(
            'The user has already responded to the quiz, and it allows only one response.',
            [generalError('You already responded to this quiz.')]
          ),
          410: errors('The quiz has expired.', [
            generalError('Quiz has expired'),
          ]),
          422: errorCases(
            "The answers don't fit the quiz's questions. There is one error per answer that doesn't fit, with its `index`.",
            {
              count: {
                summary: 'The number of answers differs from the questions',
                errors: [
                  {
                    field: 'answers',
                    message:
                      'Answers length must equal questions length. Expected 2.',
                    value: 1,
                    expected: 2,
                  },
                ],
              },
              answers: {
                summary: "Answers don't match their questions",
                errors: [
                  {
                    field: 'answers',
                    index: 0,
                    message: 'Answer choice must be between 0 and 1',
                    value: 5,
                  },
                  {
                    field: 'answers',
                    index: 1,
                    message:
                      'Answer type does not match Question type. Expected FillIn',
                    value: 'MultipleChoice',
                    expected: 'FillIn',
                  },
                ],
              },
            }
          ),
        },
      }),
    },
  })
}
