import { Router } from 'express'

import UserController from './user-controller'
import authenticate from 'api/middleware/auth'
import { pagedFormatQuery } from 'api/middleware/validation/paging'
import { validateRequest } from 'api/middleware/validation/validate-request'
import * as schemas from 'api/middleware/validation/user'
import { ALLOWED_ROLES_ANY } from 'domain/users/user'
import { formatQuery } from 'api/middleware/validation/format'
import { versioned } from 'api/common/versioning'

export default function userRoutes(c: UserController): Router {
  const router = Router()
  const validateFormat = validateRequest({ query: formatQuery })
  const validatePagedFormat = validateRequest({ query: pagedFormatQuery })

  // The authenticated user's own info, without sensitive fields
  router.get(
    '/me',
    authenticate({ allowedRoles: ALLOWED_ROLES_ANY }),
    versioned({ 2: [c.getUserDataV2], 3: [c.getUserData] })
  )

  // The authenticated user's quizzes as listing or full format
  router.get(
    '/me/quizzes',
    authenticate({ allowedRoles: ALLOWED_ROLES_ANY }),
    versioned({
      2: [validateFormat, c.getUsersQuizzesV2],
      3: [validatePagedFormat, c.getUsersQuizzes],
    })
  )

  // The authenticated user's results for all quizzes as listing or full format
  router.get(
    '/me/results',
    authenticate({ allowedRoles: ALLOWED_ROLES_ANY }),
    versioned({
      2: [validateFormat, c.getUsersResultsV2],
      3: [validatePagedFormat, c.getUsersResults],
    })
  )

  router.put(
    '/me/email',
    authenticate({ allowedRoles: ALLOWED_ROLES_ANY }),
    versioned({
      2: [
        validateRequest({ body: schemas.changeEmailBodyV2 }),
        c.changeUserEmailV2,
      ],
      3: [
        validateRequest({ body: schemas.changeEmailBody }),
        c.changeUserEmail,
      ],
    })
  )

  router.put(
    '/me/password',
    authenticate({ allowedRoles: ALLOWED_ROLES_ANY }),
    versioned({
      2: [
        validateRequest({ body: schemas.changePasswordBodyV2 }),
        c.changeUserPasswordV2,
      ],
      3: [
        validateRequest({ body: schemas.changePasswordBody }),
        c.changeUserPassword,
      ],
    })
  )

  router.delete(
    '/me',
    authenticate({ allowedRoles: ALLOWED_ROLES_ANY }),
    c.deleteUser
  )

  // Any user's public info, for any signed-in user. Must come after the /me routes.
  router.get(
    '/:id',
    authenticate({ allowedRoles: ALLOWED_ROLES_ANY }),
    versioned({ 2: [c.getUserByIdV2], 3: [c.getUserById] })
  )

  // A user's results for the quizzes the authenticated teacher made. Added in
  // v3, so auth is inside the chain: a v2 request gets 404, not 401.
  router.get(
    '/:id/results',
    versioned({
      3: [
        authenticate({ allowedRoles: ['teacher'] }),
        validatePagedFormat,
        c.getResultsForUser,
      ],
    })
  )

  // Signs in a user
  router.post(
    '/auth',
    versioned({
      2: [
        validateRequest({ body: schemas.authorizeUserBodyV2 }),
        c.authorizeUserV2,
      ],
      3: [
        validateRequest({ body: schemas.authorizeUserBody }),
        c.authorizeUser,
      ],
    })
  )

  // Registers a user
  router.post(
    '/',
    versioned({
      2: [
        validateRequest({ body: schemas.registerUserBodyV2 }),
        c.registerUser,
      ],
      3: [validateRequest({ body: schemas.registerUserBody }), c.registerUser],
    })
  )

  return router
}
