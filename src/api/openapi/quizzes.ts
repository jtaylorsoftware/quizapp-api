import { OpenAPIRegistry } from '@asteasolutions/zod-to-openapi'

import { openapi, z } from 'api/openapi/zod'
import {
  authenticated,
  badRequest,
  DateTime,
  empty,
  errors,
  forbidden,
  formatError,
  forVersion,
  generalError,
  idParams,
  IdResponse,
  json,
  jsonBody,
  notFound,
  ObjectId,
  schemaFor,
  unauthorized,
  versionPath,
  withIdV2,
  wrongRole,
} from 'api/openapi/common'
import { formatQuery } from 'api/middleware/validation/format'
import {
  createQuizBody,
  createQuizBodyV2,
  editQuizBodyWithId,
  editQuizBodyWithIdV2,
} from 'api/middleware/validation/quiz'
import {
  FormQuestionDto,
  QuestionDto,
  QuizFormResponse,
  QuizFormResponseV2,
  QuizListingResponse,
  QuizListingResponseV2,
  QuizResponse,
  QuizResponseV2,
} from 'application/quizzes/dto/quiz'

// ---- Questions ----

const AnswerChoice = z.object({
  text: z.string().openapi({ description: 'The text of the answer.' }),
})

const MultipleChoiceQuestion = z
  .object({
    type: z.literal('MultipleChoice'),
    text: z.string().openapi({ description: 'The question prompt.' }),
    correctAnswer: z
      .int()
      .openapi({ description: 'The index of the correct answer.' }),
    answers: z.array(AnswerChoice).openapi({
      description: 'The answer choices. Only one is correct.',
    }),
  })
  .openapi('MultipleChoiceQuestion', {
    description: 'A multiple-choice question with one correct answer.',
  })

const FillInQuestion = z
  .object({
    type: z.literal('FillIn'),
    text: z.string().openapi({ description: 'The question prompt.' }),
    correctAnswer: z
      .string()
      .openapi({ description: 'The exact text of the correct answer.' }),
  })
  .openapi('FillInQuestion', {
    description: 'A fill-in-the-blank question with one correct answer.',
  })

export const Question = schemaFor<QuestionDto>()(
  z
    .discriminatedUnion('type', [MultipleChoiceQuestion, FillInQuestion])
    .openapi('Question', {
      description: 'A quiz question with its correct answer.',
    })
)

const MultipleChoiceFormQuestion = MultipleChoiceQuestion.omit({
  correctAnswer: true,
}).openapi('MultipleChoiceFormQuestion', {
  description: 'A multiple-choice question without its correct answer.',
})

const FillInFormQuestion = FillInQuestion.omit({
  correctAnswer: true,
}).openapi('FillInFormQuestion', {
  description: 'A fill-in-the-blank question without its correct answer.',
})

const FormQuestion = schemaFor<FormQuestionDto>()(
  z
    .discriminatedUnion('type', [
      MultipleChoiceFormQuestion,
      FillInFormQuestion,
    ])
    .openapi('FormQuestion', {
      description: 'A quiz question as shown to users answering the quiz.',
    })
)

// ---- Responses ----

export const QuizListing = schemaFor<QuizListingResponse>()(
  z
    .object({
      id: ObjectId,
      date: DateTime,
      user: ObjectId.openapi({ description: 'The id of the quiz owner.' }),
      title: z.string(),
      expiration: DateTime,
      isPublic: z.boolean().openapi({
        description:
          'Whether any user may take the quiz. A private quiz is only for its allowedUsers.',
      }),
      showCorrectAnswers: z.boolean().openapi({
        description: 'Whether results show the correct answers.',
      }),
      allowMultipleResponses: z.boolean(),
      publishResults: z.boolean().openapi({
        description: 'Whether users who take the quiz see their score.',
      }),
      resultsCount: z.int(),
      questionCount: z.int(),
    })
    .openapi('QuizListing', {
      description:
        "A quiz's settings with counts in place of its questions and results.",
    })
)

export const Quiz = schemaFor<QuizResponse>()(
  QuizListing.extend({
    questions: z.array(Question),
    allowedUsers: z.array(z.string()).openapi({
      description:
        'Usernames of the users allowed to take the quiz when it is private.',
    }),
  }).openapi('Quiz', { description: 'A quiz in full, for its owner.' })
)

export const QuizListingV2 = schemaFor<QuizListingResponseV2>()(
  withIdV2(QuizListing).openapi('QuizListing', {
    description:
      "A quiz's settings with counts in place of its questions and results.",
  })
)

export const QuizV2 = schemaFor<QuizResponseV2>()(
  withIdV2(Quiz)
    .extend({
      results: z.array(ObjectId).openapi({
        description: 'Ids of the results submitted for the quiz, oldest first.',
      }),
    })
    .openapi('Quiz', { description: 'A quiz in full, for its owner.' })
)

const QuizForm = schemaFor<QuizFormResponse>()(
  z
    .object({
      id: ObjectId,
      date: DateTime,
      user: z.string().openapi({ description: 'The username of the owner.' }),
      title: z.string(),
      expiration: DateTime,
      publishResults: z.boolean().openapi({
        description: 'Whether users who take the quiz see their score.',
      }),
      questions: z.array(FormQuestion),
    })
    .openapi('QuizForm', {
      description:
        'A quiz for users to answer, without its correct answers or the settings only its owner needs.',
    })
)

const QuizFormV2 = schemaFor<QuizFormResponseV2>()(
  withIdV2(QuizForm).openapi('QuizForm', {
    description:
      'A quiz for users to answer, without its correct answers or the settings only its owner needs.',
  })
)

// ---- Requests ----

const createQuizDescription = {
  description:
    'A new quiz. `expiration` must be in the future. Unknown fields are ignored.',
}

const editQuizDescription = {
  description:
    'The edited quiz. Questions may change only in their text: their number, types and correct answers must stay the same. `expiration` may stay in the past, but a changed one must be in the future. Other fields, such as those the server sets, are ignored, so a client can send back the quiz it fetched.',
}

const editedQuizId = z.string().openapi({
  description: "The quiz's id. Must equal the id in the path.",
})

// ---- Paths ----

export function registerQuizPaths(registry: OpenAPIRegistry, version: number) {
  const schemas = forVersion(version, {
    2: {
      quiz: QuizV2,
      listing: QuizListingV2,
      form: QuizFormV2,
      create: openapi(
        createQuizBodyV2,
        'CreateQuizRequest',
        createQuizDescription
      ),
      edit: openapi(
        editQuizBodyWithIdV2(editedQuizId),
        'EditQuizRequest',
        editQuizDescription
      ),
    },
    3: {
      quiz: Quiz,
      listing: QuizListing,
      form: QuizForm,
      create: openapi(
        createQuizBody,
        'CreateQuizRequest',
        createQuizDescription
      ),
      edit: openapi(
        editQuizBodyWithId(editedQuizId),
        'EditQuizRequest',
        editQuizDescription
      ),
    },
  })!

  const notOwner = (message: string) =>
    forbidden('The user does not own the quiz.', message)

  // An empty title, and an empty question text: v3 reports the question's index, v2
  // one error for the whole questions field, with it as the value
  const questions = [
    {
      type: 'MultipleChoice',
      text: 'q1',
      correctAnswer: 0,
      answers: [{ text: 'a' }, { text: 'b' }],
    },
    { type: 'FillIn', text: '', correctAnswer: 'b' },
  ]
  const titleError = {
    field: 'title',
    message: "Title can't be empty",
    value: '',
  }
  const quizErrors = forVersion(version, {
    2: [
      titleError,
      {
        field: 'questions',
        message: 'One or more questions has empty question text',
        value: questions,
      },
    ],
    3: [
      titleError,
      {
        field: 'questions',
        index: 1,
        message: 'Question text must be a non-empty string',
        value: '',
      },
    ],
  })!

  registry.registerPath({
    method: 'get',
    path: versionPath(version, '/quizzes/{id}'),
    tags: ['quizzes'],
    summary: "Gets one of the signed-in teacher's quizzes.",
    security: authenticated,
    request: { params: idParams, query: formatQuery },
    responses: {
      200: json(
        'The quiz in the requested format.',
        z.union([schemas.quiz, schemas.listing])
      ),
      400: badRequest(version, { pathId: true, example: [formatError] }),
      401: unauthorized,
      403: notOwner('You do not have permission to access this quiz'),
      404: forVersion(version, {
        2: notFound('quiz'),
        3: notFound('quiz', 'Quiz could not be found', {
          version,
          pathId: true,
        }),
      })!,
    },
  })

  registry.registerPath({
    method: 'delete',
    path: versionPath(version, '/quizzes/{id}'),
    tags: ['quizzes'],
    summary: "Deletes one of the signed-in teacher's quizzes and its results.",
    security: authenticated,
    request: { params: idParams },
    responses: {
      204: empty('The quiz was deleted.'),
      ...(version < 3 && { 400: badRequest(version, { pathId: true }) }),
      401: unauthorized,
      403: notOwner('You do not have permission to delete this quiz'),
      404: notFound('quiz', 'Quiz could not be found', {
        version,
        pathId: true,
      }),
    },
  })

  registry.registerPath({
    method: 'get',
    path: versionPath(version, '/quizzes/{id}/form'),
    tags: ['quizzes'],
    summary: 'Gets a quiz as a form to answer, without its correct answers.',
    security: authenticated,
    request: { params: idParams },
    responses: {
      200: json('The quiz form.', schemas.form),
      ...(version < 3 && { 400: badRequest(version, { pathId: true }) }),
      401: unauthorized,
      403: forbidden(
        'The quiz is private and the user is neither its owner nor one of its allowedUsers.',
        'You do not have permission to view this quiz',
        { anyRole: true }
      ),
      404: forVersion(version, {
        2: notFound('quiz'),
        3: notFound('quiz', 'Quiz could not be found', {
          version,
          pathId: true,
        }),
      })!,
    },
  })

  registry.registerPath({
    method: 'post',
    path: versionPath(version, '/quizzes/'),
    tags: ['quizzes'],
    summary: 'Creates a quiz owned by the signed-in teacher.',
    security: authenticated,
    request: { body: jsonBody(schemas.create) },
    responses: {
      200: json('The id of the created quiz.', IdResponse),
      400: badRequest(version, { example: quizErrors }),
      // createQuiz throws AuthUserNotFoundError when the token's user is gone
      401: errors(
        "The auth token is missing or invalid, with no body. Or the signed-in user's account no longer exists.",
        [generalError('Quiz owner user could not be found')]
      ),
      403: wrongRole,
    },
  })

  registry.registerPath({
    method: 'put',
    path: versionPath(version, '/quizzes/{id}/edit'),
    tags: ['quizzes'],
    summary: "Edits one of the signed-in teacher's quizzes.",
    security: authenticated,
    request: { params: idParams, body: jsonBody(schemas.edit) },
    responses: {
      204: empty('The quiz was edited.'),
      400: badRequest(version, { pathId: true, example: quizErrors }),
      401: unauthorized,
      403: notOwner('You do not have permission to edit this quiz'),
      404: notFound('quiz', 'Quiz could not be found', {
        version,
        pathId: true,
      }),
      409: errors(
        "The edits change something that can't change: the number of questions, a question's type or correct answer, or an expiration moved into the past.",
        [
          {
            field: 'questions',
            message:
              'Cannot change correctAnswers or number of questions for existing quiz',
            // v2 sends the error as the service made it, without a value
            ...(version >= 3 && { value: null }),
          },
        ]
      ),
    },
  })
}
