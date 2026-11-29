import { Router } from 'express'
import { query } from 'express-validator'

import ResultController from 'controllers/result'
import authenticate from 'middleware/auth'
import { pagingValidators } from 'middleware/validation/paging'
import resolveErrors from 'middleware/validation/resolve-errors'
import * as validators from 'middleware/validation/result'
import { ALLOWED_ROLES_ANY } from 'models/user'
import { checkFormat } from 'middleware/validation/format'
import { versioned } from './versioning'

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
