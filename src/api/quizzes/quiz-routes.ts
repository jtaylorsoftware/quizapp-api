import { Router } from 'express'

import QuizController from './quiz-controller'
import authenticate from 'api/middleware/auth'
import * as validators from 'api/middleware/validation/quiz'
import resolveErrors from 'api/middleware/validation/resolve-errors'
import { ALLOWED_ROLES_ANY } from 'persistence/users/user-model'
import { checkFormat } from 'api/middleware/validation/format'
import { versioned } from 'api/common/versioning'

export default function quizRoutes(c: QuizController): Router {
  const router = Router()

  // Returns a quiz as listing or full format, only if the request user owns it
  router.get(
    '/:id',
    authenticate({ allowedRoles: ['teacher'] }),
    versioned({
      2: [checkFormat, resolveErrors, c.getQuizV2],
      3: [checkFormat, resolveErrors, c.getQuiz],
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
    validators.checkTitle,
    validators.checkIsPublic,
    validators.checkPublishResults,
    validators.checkExpiration,
    validators.checkAllowedUsers,
    validators.checkQuestions,
    resolveErrors,
    c.createQuiz
  )

  // Edits an existing quiz
  router.put(
    '/:id/edit',
    authenticate({ allowedRoles: ['teacher'] }),
    validators.checkTitle,
    validators.checkIsPublic,
    validators.checkPublishResults,
    validators.checkAllowedUsers,
    validators.checkQuestions,
    resolveErrors,
    c.editQuiz
  )

  // Deletes a quiz
  router.delete(
    '/:id',
    authenticate({ allowedRoles: ['teacher'] }),
    c.deleteQuiz
  )

  return router
}
