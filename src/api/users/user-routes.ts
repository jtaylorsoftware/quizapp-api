import { Router } from 'express'
import { check } from 'express-validator'

import UserController from './user-controller'
import authenticate from 'api/middleware/auth'
import { pagingValidators } from 'api/middleware/validation/paging'
import resolveErrors from 'api/middleware/validation/resolve-errors'
import * as validators from 'api/middleware/validation/user'
import { ALLOWED_ROLES_ANY } from 'domain/users/user'
import { checkFormat } from 'api/middleware/validation/format'
import { versioned } from 'api/common/versioning'

export default function userRoutes(c: UserController): Router {
  const router = Router()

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
      2: [checkFormat, resolveErrors, c.getUsersQuizzesV2],
      3: [checkFormat, ...pagingValidators, resolveErrors, c.getUsersQuizzes],
    })
  )

  // The authenticated user's results for all quizzes as listing or full format
  router.get(
    '/me/results',
    authenticate({ allowedRoles: ALLOWED_ROLES_ANY }),
    versioned({
      2: [checkFormat, resolveErrors, c.getUsersResultsV2],
      3: [checkFormat, ...pagingValidators, resolveErrors, c.getUsersResults],
    })
  )

  router.put(
    '/me/email',
    authenticate({ allowedRoles: ALLOWED_ROLES_ANY }),
    validators.checkEmail,
    resolveErrors,
    c.changeUserEmail
  )

  router.put(
    '/me/password',
    authenticate({ allowedRoles: ALLOWED_ROLES_ANY }),
    validators.checkPassword,
    resolveErrors,
    c.changeUserPassword
  )

  router.delete(
    '/me',
    authenticate({ allowedRoles: ALLOWED_ROLES_ANY }),
    c.deleteUser
  )

  // Any user's public info. Must come after the /me routes.
  router.get('/:id', versioned({ 2: [c.getUserByIdV2], 3: [c.getUserById] }))

  // A user's results for the quizzes the authenticated teacher made. Added in
  // v3, so auth is inside the chain: a v2 request gets 404, not 401.
  router.get(
    '/:id/results',
    versioned({
      3: [
        authenticate({ allowedRoles: ['teacher'] }),
        checkFormat,
        ...pagingValidators,
        resolveErrors,
        c.getResultsForUser,
      ],
    })
  )

  router.post(
    '/auth',
    check('username', 'Please enter your username.').isLength({
      min: 1,
      max: 50,
    }),
    check('password', 'Please enter your password.').isLength({
      min: 1,
      max: 50,
    }),
    resolveErrors,
    c.authorizeUser
  )

  // Registers a user
  router.post(
    '/',
    validators.checkUsername,
    validators.checkEmail,
    validators.checkPassword,
    resolveErrors,
    c.registerUser
  )

  return router
}
