import { Router } from 'express'
import { query } from 'express-validator'

import ResultController from './result-controller'
import authenticate from 'api/middleware/auth'
import { pagingValidators } from 'api/middleware/validation/paging'
import resolveErrors from 'api/middleware/validation/resolve-errors'
import * as validators from 'api/middleware/validation/result'
import { ALLOWED_ROLES_ANY } from 'persistence/users/user-model'
import { checkFormat } from 'api/middleware/validation/format'
import { versioned } from 'api/common/versioning'

export default function resultRoutes(c: ResultController): Router {
  const router = Router()

  // Gets a user's result, or all results for a quiz, as listings or full
  router.get(
    '/',
    authenticate({ allowedRoles: ALLOWED_ROLES_ANY }),
    versioned({
      2: [
        checkFormat,
        query('quiz', 'Quiz id is required').exists(),
        query('user').exists().optional(),
        resolveErrors,
        c.getResultsV2,
      ],
      3: [
        checkFormat,
        query('quiz', 'Quiz id is required').exists(),
        query('user').exists().optional(),
        // Only used when listing all results for a quiz (no `user` query)
        ...pagingValidators,
        resolveErrors,
        c.getResults,
      ],
    })
  )

  // Posts a response to a quiz
  router.post(
    '/',
    authenticate({ allowedRoles: ALLOWED_ROLES_ANY }),
    validators.checkAnswers,
    query('quiz', 'Quiz id is required').exists(),
    resolveErrors,
    c.submitResult
  )

  return router
}
