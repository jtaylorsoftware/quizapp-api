import { Router } from 'express'

import ResultController from './result-controller'
import authenticate from 'api/middleware/auth'
import { validateRequest } from 'api/middleware/validation/validate-request'
import * as schemas from 'api/middleware/validation/result'
import { ALLOWED_ROLES_ANY } from 'domain/users/user'
import { versioned } from 'api/common/versioning'
import { pagedFormatQuery } from 'api/middleware/validation/paging'
import { formatQuery } from 'api/middleware/validation/format'

/**
 * v2's `/results`. v3 moved these routes under `/quizzes/:id/results`, so auth
 * is inside each chain: a v3 request gets 404, not 401.
 */
export function resultRoutesV2(c: ResultController): Router {
  const router = Router()

  // v2 only: gets a user's result, or all results for a quiz, as listings or full.
  // Replaced by /quizzes/:id/results in v3.
  router.get(
    '/',
    versioned({
      2: [
        authenticate({ allowedRoles: ALLOWED_ROLES_ANY }),
        validateRequest({ query: schemas.getResultsQueryV2 }),
        c.getResultsV2,
      ],
      3: null,
    })
  )

  // v2 only: posts a response to a quiz. Replaced by POST /quizzes/:id/results in v3
  router.post(
    '/',
    versioned({
      2: [
        authenticate({ allowedRoles: ALLOWED_ROLES_ANY }),
        validateRequest({
          body: schemas.submitResultBodyV2,
          query: schemas.submitResultQueryV2,
        }),
        c.submitResultV2,
      ],
      3: null,
    })
  )

  return router
}

/**
 * A quiz's results, mounted at `/quizzes/:id/results`. Added in v3, so auth is
 * inside each chain: a v2 request gets 404, not 401.
 */
export function quizResultRoutes(c: ResultController): Router {
  const router = Router({ mergeParams: true })
  const auth = authenticate({ allowedRoles: ALLOWED_ROLES_ANY })

  // A page of the quiz's results as listings or full, only if the request user owns the quiz
  router.get(
    '/',
    versioned({
      3: [auth, validateRequest({ query: pagedFormatQuery }), c.getQuizResults],
    })
  )

  // One user's result for the quiz as listing or full, only if the request user
  // submitted it or owns the quiz
  router.get(
    '/:userId',
    versioned({
      3: [auth, validateRequest({ query: formatQuery }), c.getQuizResult],
    })
  )

  // Posts a response to the quiz
  router.post(
    '/',
    versioned({
      3: [
        auth,
        validateRequest({ body: schemas.submitResultBody }),
        c.submitResult,
      ],
    })
  )

  return router
}
