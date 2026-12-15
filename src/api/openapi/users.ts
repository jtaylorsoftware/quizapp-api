import { OpenAPIRegistry, ResponseConfig } from '@asteasolutions/zod-to-openapi'

import { openapi, z } from 'api/openapi/zod'
import {
  authenticated,
  badRequest,
  DateTime,
  empty,
  errorCases,
  errors,
  formatError,
  forVersion,
  idParams,
  json,
  jsonBody,
  limitError,
  invalidPathId,
  notFound,
  ObjectId,
  pageOf,
  schemaFor,
  TokenResponse,
  unauthorized,
  unauthorizedOrDeleted,
  versionPath,
  withIdV2,
  wrongRole,
} from 'api/openapi/common'
import { Quiz, QuizListing, QuizListingV2, QuizV2 } from 'api/openapi/quizzes'
import { ResultListingV2, ResultPage, ResultV2 } from 'api/openapi/results'
import { formatQuery } from 'api/middleware/validation/format'
import { pagedFormatQuery } from 'api/middleware/validation/paging'
import {
  authorizeUserBody,
  changeEmailBody,
  changePasswordBody,
  registerUserBody,
} from 'api/middleware/validation/user'
import { Page } from 'application/common/paging'
import {
  QuizListingResponse,
  QuizListingResponseV2,
  QuizResponse,
  QuizResponseV2,
} from 'application/quizzes/dto/quiz'
import {
  ResultListingResponseV2,
  ResultResponseV2,
} from 'application/results/dto/result'
import {
  PublicUserResponse,
  PublicUserResponseV2,
  UserProfileResponse,
  UserProfileResponseV2,
} from 'application/users/dto/user'
import { ALLOWED_ROLES_ANY, UserRole } from 'domain/users/user'

// ---- Responses ----

const Role = schemaFor<UserRole>()(
  z.enum(ALLOWED_ROLES_ANY).openapi('Role', {
    description: "A user's role, which controls what they may do.",
  })
)

const UserProfile = schemaFor<UserProfileResponse>()(
  z
    .object({
      id: ObjectId,
      date: DateTime,
      username: z.string(),
      email: z.string(),
      role: Role,
    })
    .openapi('UserProfile', { description: "The signed-in user's own data." })
)

const UserProfileV2 = schemaFor<UserProfileResponseV2>()(
  withIdV2(UserProfile)
    .extend({
      quizzes: z.array(ObjectId).openapi({
        description: 'Ids of the quizzes the user created, oldest first.',
      }),
      results: z.array(ObjectId).openapi({
        description: 'Ids of the results the user submitted, oldest first.',
      }),
    })
    .openapi('UserProfile', { description: "The signed-in user's own data." })
)

const User = schemaFor<PublicUserResponse>()(
  z
    .object({ id: ObjectId, username: z.string(), role: Role })
    .openapi('User', { description: "Any user's public data." })
)

const UserV2 = schemaFor<PublicUserResponseV2>()(
  withIdV2(User)
    .extend({
      quizzes: z.array(ObjectId).openapi({
        description: 'Ids of the quizzes the user created, oldest first.',
      }),
    })
    .openapi('User', { description: "Any user's public data." })
)

const QuizPage = schemaFor<Page<QuizResponse> | Page<QuizListingResponse>>()(
  z.union([
    pageOf(Quiz, 'Quizzes').openapi('QuizPage'),
    pageOf(QuizListing, 'Quizzes').openapi('QuizListingPage'),
  ])
)

const QuizzesV2 = schemaFor<QuizResponseV2[] | QuizListingResponseV2[]>()(
  z.union([z.array(QuizV2), z.array(QuizListingV2)])
)

const ResultsV2 = schemaFor<ResultResponseV2[] | ResultListingResponseV2[]>()(
  z.union([z.array(ResultV2), z.array(ResultListingV2)])
)

// ---- Paths ----

const emailError = {
  field: 'email',
  message: 'Email field must be in the form of a valid email',
  value: 'not-an-email',
}

export function registerUserPaths(registry: OpenAPIRegistry, version: number) {
  const schemas = forVersion(version, {
    2: {
      profile: UserProfileV2,
      user: UserV2,
      listQuery: formatQuery,
      listError: formatError,
      quizzes: json("The user's quizzes in the requested format.", QuizzesV2),
      results: json("The user's results in the requested format.", ResultsV2),
    },
    3: {
      profile: UserProfile,
      user: User,
      listQuery: pagedFormatQuery,
      listError: limitError,
      quizzes: json(
        "A page of the user's quizzes in the requested format.",
        QuizPage
      ),
      results: json(
        "A page of the user's results in the requested format.",
        ResultPage
      ),
    },
  })!

  registry.registerPath({
    method: 'post',
    path: versionPath(version, '/users/'),
    tags: ['users', 'auth'],
    summary: 'Registers a user.',
    request: {
      body: jsonBody(openapi(registerUserBody, 'RegisterUserRequest')),
    },
    responses: {
      200: json('An auth token for the new user.', TokenResponse),
      400: badRequest(version, { example: [emailError] }),
      409: errors('The username or email is already in use.', [
        {
          field: 'email',
          message: 'Email is already in use.',
          value: 'me@example.com',
        },
        {
          field: 'username',
          message: 'Username is already in use.',
          value: 'user123',
        },
      ]),
    },
  })

  // A wrong password's error leaves the password out: v2 sends no value, v3 a null one
  const wrongPassword = {
    field: 'password',
    message: 'Invalid credentials.',
    ...(version >= 3 && { value: null }),
  }

  registry.registerPath({
    method: 'post',
    path: versionPath(version, '/users/auth'),
    tags: ['auth', 'users'],
    summary: 'Signs in a user.',
    request: {
      body: jsonBody(openapi(authorizeUserBody, 'AuthorizeUserRequest')),
    },
    responses: {
      200: json('An auth token for the user.', TokenResponse),
      ...forVersion<Record<number, ResponseConfig>>(version, {
        2: {
          400: badRequest(version, {
            example: [wrongPassword],
            also: 'Or the username or password is wrong.',
          }),
        },
        3: {
          400: badRequest(version, {
            example: [
              {
                field: 'password',
                message: 'Please enter your password.',
                value: '',
              },
            ],
          }),
          401: errorCases('The username or password is wrong.', {
            username: {
              summary: 'No user has the username',
              errors: [
                {
                  field: 'username',
                  message: 'No matching username found.',
                  value: 'user123',
                },
              ],
            },
            password: {
              summary: 'The password is wrong',
              errors: [wrongPassword],
            },
          }),
        },
      }),
    },
  })

  registry.registerPath({
    method: 'get',
    path: versionPath(version, '/users/me'),
    tags: ['users'],
    summary: "Gets the signed-in user's profile.",
    security: authenticated,
    responses: {
      200: json("The user's profile.", schemas.profile),
      401: unauthorizedOrDeleted,
    },
  })

  registry.registerPath({
    method: 'delete',
    path: versionPath(version, '/users/me'),
    tags: ['users'],
    summary:
      "Deletes the signed-in user's account, with their quizzes and results.",
    security: authenticated,
    responses: {
      204: empty('The account was deleted.'),
      401: unauthorized,
      404: notFound('account', 'User could not be found'),
    },
  })

  registry.registerPath({
    method: 'get',
    path: versionPath(version, '/users/me/quizzes'),
    tags: ['users', 'quizzes'],
    summary: 'Gets the quizzes the signed-in user created.',
    security: authenticated,
    request: { query: schemas.listQuery },
    responses: {
      200: schemas.quizzes,
      400: badRequest(version, { example: [schemas.listError] }),
      401: unauthorized,
    },
  })

  registry.registerPath({
    method: 'get',
    path: versionPath(version, '/users/me/results'),
    tags: ['users', 'results'],
    summary: 'Gets the results the signed-in user submitted.',
    security: authenticated,
    request: { query: schemas.listQuery },
    responses: {
      200: schemas.results,
      400: badRequest(version, { example: [schemas.listError] }),
      401: unauthorized,
    },
  })

  registry.registerPath({
    method: 'put',
    path: versionPath(version, '/users/me/email'),
    tags: ['users'],
    summary: "Changes the signed-in user's email.",
    security: authenticated,
    request: {
      body: jsonBody(openapi(changeEmailBody, 'ChangeEmailRequest')),
    },
    responses: {
      204: empty('The email was changed.'),
      400: badRequest(version, { example: [emailError] }),
      401: unauthorized,
      409: errors('The email is already in use.', [
        {
          field: 'email',
          message: 'Email is already in use.',
          value: 'me@example.com',
        },
      ]),
    },
  })

  registry.registerPath({
    method: 'put',
    path: versionPath(version, '/users/me/password'),
    tags: ['users', 'auth'],
    summary: "Changes the signed-in user's password.",
    security: authenticated,
    request: {
      body: jsonBody(openapi(changePasswordBody, 'ChangePasswordRequest')),
    },
    responses: {
      204: empty('The password was changed.'),
      400: badRequest(version, {
        example: [
          {
            field: 'password',
            message: 'Password field must be between 8 and 20 characters long.',
            value: 'short',
          },
        ],
      }),
      401: unauthorized,
    },
  })

  registry.registerPath({
    method: 'get',
    path: versionPath(version, '/users/{id}'),
    tags: ['users'],
    summary: "Gets any user's public data.",
    request: { params: idParams },
    responses: {
      200: json("The user's public data.", schemas.user),
      ...(version < 3 && { 400: badRequest(version, { pathId: true }) }),
      404: forVersion(version, {
        2: notFound('user'),
        3: notFound('user', 'User could not be found', {
          version,
          pathId: true,
        }),
      })!,
    },
  })

  if (version >= 3) {
    registry.registerPath({
      method: 'get',
      path: versionPath(version, '/users/{id}/results'),
      tags: ['users', 'results'],
      summary:
        "Gets a user's results for the quizzes the signed-in teacher created.",
      description:
        "Scores and answers are always included, even for quizzes that don't publish results to the users who take them.",
      security: authenticated,
      request: { params: idParams, query: pagedFormatQuery },
      responses: {
        200: json(
          "A page of the user's results in the requested format. Empty if the user doesn't exist.",
          ResultPage
        ),
        400: badRequest(version, { pathId: true, example: [formatError] }),
        401: unauthorized,
        403: wrongRole,
        404: invalidPathId,
      },
    })
  }
}
