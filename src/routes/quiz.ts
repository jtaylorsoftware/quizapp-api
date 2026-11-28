import { Router } from 'express'

import QuizController from 'controllers/quiz'
import authenticate from 'middleware/auth'
import * as validators from 'middleware/validation/quiz'
import resolveErrors from 'middleware/validation/resolve-errors'
import { ALLOWED_ROLES_ANY } from 'models/user'
import { checkFormat } from 'middleware/validation/format'
import { versioned } from './versioning'

export default function quizRoutes(c: QuizController): Router {
  const router = Router()

  // Returns a quiz as listing or full format, only if the request user owns it
  router.get(
    '/:id',
    authenticate({ allowedRoles: ['teacher'] }),
    versioned({
      3: [checkFormat, resolveErrors, c.getQuizV3],
    })
  )

  // Returns a quiz as a form for a user to answer
  router.get(
    '/:id/form',
    authenticate({ allowedRoles: ALLOWED_ROLES_ANY }),
    c.getQuizFormV2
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
    c.createQuizV2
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
    c.editQuizV2
  )

  // Deletes a quiz
  router.delete(
    '/:id',
    authenticate({ allowedRoles: ['teacher'] }),
    c.deleteQuizV2
  )

  return router
}
