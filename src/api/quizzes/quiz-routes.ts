import { Router } from 'express'

import QuizController from './quiz-controller'
import authenticate from 'api/middleware/auth'
import * as schemas from 'api/middleware/validation/quiz'
import { validateRequest } from 'api/middleware/validation/validate-request'
import { ALLOWED_ROLES_ANY } from 'domain/users/user'
import { formatQuery } from 'api/middleware/validation/format'
import { versioned } from 'api/common/versioning'

export default function quizRoutes(c: QuizController): Router {
  const router = Router()
  const validateFormat = validateRequest({ query: formatQuery })

  // Returns a quiz as listing or full format, only if the request user owns it
  router.get(
    '/:id',
    authenticate({ allowedRoles: ['teacher'] }),
    versioned({
      2: [validateFormat, c.getQuizV2],
      3: [validateFormat, c.getQuiz],
    })
  )

  // Returns a quiz as a form for a user to answer
  router.get(
    '/:id/form',
    authenticate({ allowedRoles: ALLOWED_ROLES_ANY }),
    versioned({ 2: [c.getQuizFormV2], 3: [c.getQuizForm] })
  )

  // Creates a new quiz
  router.post(
    '/',
    authenticate({ allowedRoles: ['teacher'] }),
    versioned({
      2: [validateRequest({ body: schemas.createQuizBodyV2 }), c.createQuiz],
      3: [validateRequest({ body: schemas.createQuizBody }), c.createQuiz],
    })
  )

  // Edits an existing quiz. The body's quiz id must match :id; fields the server
  // sets (user, dates, counts) are ignored. `:id` is one path segment, so a string.
  router.put(
    '/:id/edit',
    authenticate({ allowedRoles: ['teacher'] }),
    versioned({
      2: [
        validateRequest({
          body: (req) => schemas.editQuizBodyV2(req.params.id as string),
        }),
        c.editQuizV2,
      ],
      3: [
        validateRequest({
          body: (req) => schemas.editQuizBody(req.params.id as string),
        }),
        c.editQuiz,
      ],
    })
  )

  // Deletes a quiz
  router.delete(
    '/:id',
    authenticate({ allowedRoles: ['teacher'] }),
    c.deleteQuiz
  )

  return router
}
