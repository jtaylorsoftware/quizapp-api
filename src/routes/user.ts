import { Router } from 'express'
import { check } from 'express-validator'

import UserController from 'controllers/user'
import authenticate from 'middleware/auth'
import { pagingValidators } from 'middleware/validation/paging'
import resolveErrors from 'middleware/validation/resolve-errors'
import * as validators from 'middleware/validation/user'
import { ALLOWED_ROLES_ANY } from 'models/user'
import { checkFormat } from 'middleware/validation/format'
import { versioned } from './versioning'

export default function userRoutes(c: UserController): Router {
  const router = Router()

  // The authenticated user's own info, without sensitive fields
  router.get(
    '/me',
    authenticate({ allowedRoles: ALLOWED_ROLES_ANY }),
    versioned({ 3: [c.getUserDataV3] })
  )

  // The authenticated user's quizzes as listing or full format
  router.get(
    '/me/quizzes',
    authenticate({ allowedRoles: ALLOWED_ROLES_ANY }),
    versioned({
      3: [checkFormat, ...pagingValidators, resolveErrors, c.getUsersQuizzesV3],
    })
  )

  // The authenticated user's results for all quizzes as listing or full format
  router.get(
    '/me/results',
    authenticate({ allowedRoles: ALLOWED_ROLES_ANY }),
    versioned({
      3: [checkFormat, ...pagingValidators, resolveErrors, c.getUsersResultsV3],
    })
  )

  router.put(
    '/me/email',
    authenticate({ allowedRoles: ALLOWED_ROLES_ANY }),
    validators.checkEmail,
    resolveErrors,
    c.changeUserEmailV2
  )

  router.put(
    '/me/password',
    authenticate({ allowedRoles: ALLOWED_ROLES_ANY }),
    validators.checkPassword,
    resolveErrors,
    c.changeUserPasswordV2
  )

  router.delete(
    '/me',
    authenticate({ allowedRoles: ALLOWED_ROLES_ANY }),
    c.deleteUserV2
  )

  // Any user's public info. Must come after the /me routes.
  router.get('/:id', versioned({ 3: [c.getUserByIdV3] }))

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
    c.authorizeUserV2
  )

  // Registers a user
  router.post(
    '/',
    validators.checkUsername,
    validators.checkEmail,
    validators.checkPassword,
    resolveErrors,
    c.registerUserV2
  )

  return router
}
