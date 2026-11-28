import { Request, Response } from 'express'
import { check, query } from 'express-validator'

import authenticate from 'middleware/auth'
import { getPageOptions, pagingValidators } from 'middleware/validation/paging'
import resolveErrors from 'middleware/validation/resolve-errors-v2'
import * as validators from 'middleware/validation/user'

import { Controller, Delete, Get, Post, Put } from 'express-di'

import { TokenResponse } from 'dto/v2/common'
import { QuizListingResponse, QuizResponse } from 'dto/v2/quiz'
import { ResultListingResponse, ResultResponse } from 'dto/v2/result'
import {
  AuthorizeUserRequest,
  ChangeEmailRequest,
  ChangePasswordRequest,
  PublicUserResponse,
  RegisterUserRequest,
  UserProfileResponse,
} from 'dto/v2/user'
import QuizServiceV2 from 'services/v2/quiz'
import ResultServiceV2 from 'services/v2/result'
import UserServiceV2 from 'services/v2/user'
import { ALLOWED_ROLES_ANY } from 'models/user'
import { Page } from 'repositories/paging'

type UserParams = {
  id: string
}

@Controller({
  root: '/api/v2/users',
})
export default class UserControllerV2 {
  constructor(
    private quizService: QuizServiceV2,
    private resultService: ResultServiceV2,
    private userService: UserServiceV2
  ) {}

  /**
   * Returns an authenticated user's info without sensitive info.
   */
  @Get('/me', [authenticate({ allowedRoles: ALLOWED_ROLES_ANY })])
  async getUserData(req: Request, res: Response<UserProfileResponse>) {
    const user = await this.userService.getUserById(req.user!.id)
    if (!user) {
      return res.status(401).end()
    }
    return res.json(user)
  }

  /**
   * Returns the request user's quizzes as either listing or full data.
   * By default, returns full format if no query string supplied.
   */
  @Get('/me/quizzes', [
    authenticate({ allowedRoles: ALLOWED_ROLES_ANY }),
    query('format', 'Valid formats: listing, full')
      .custom((format) => format === 'listing' || format === 'full')
      .optional(),
    ...pagingValidators,
    resolveErrors,
  ])
  async getUsersQuizzes(
    req: Request,
    res: Response<Page<QuizResponse> | Page<QuizListingResponse>>
  ) {
    const { format } = req.query
    const { id: userId } = req.user!
    const pageOptions = getPageOptions(req)
    let quizzes: Page<QuizResponse> | Page<QuizListingResponse> // list must be all same type
    if (!format || format === 'full') {
      quizzes = await this.quizService.getFullQuizzesByUser(userId, pageOptions)
    } else {
      quizzes = await this.quizService.getQuizzesByUserAsListing(
        userId,
        pageOptions
      )
    }
    return res.json(quizzes)
  }

  /**
   * Returns the user's results for all quizzes as listing or full format.
   */
  @Get('/me/results', [
    authenticate({ allowedRoles: ALLOWED_ROLES_ANY }),
    query('format', 'Valid formats: listing, full')
      .custom((format) => format === 'listing' || format === 'full')
      .optional(),
    ...pagingValidators,
    resolveErrors,
  ])
  async getUsersResults(
    req: Request,
    res: Response<Page<ResultResponse> | Page<ResultListingResponse>>
  ) {
    const { format } = req.query
    const { id: userId } = req.user!
    const requestUser = userId
    const pageOptions = getPageOptions(req)
    let results: Page<ResultResponse> | Page<ResultListingResponse> // list must be all same type
    if (!format || format === 'full') {
      results = await this.resultService.getAllResultsByUserAsFull(
        userId,
        requestUser,
        pageOptions
      )
    } else {
      results = await this.resultService.getAllResultsByUserAsListing(
        userId,
        requestUser,
        pageOptions
      )
    }
    return res.json(results)
  }

  /**
   * Updates the authenticated user's email
   */
  @Put('/me/email', [
    authenticate({ allowedRoles: ALLOWED_ROLES_ANY }),
    validators.checkEmail,
    resolveErrors,
  ])
  async changeUserEmail(
    req: Request<{}, unknown, ChangeEmailRequest>,
    res: Response
  ) {
    const user = req.user!.id
    const { email } = req.body
    const [success, err] = await this.userService.changeUserEmail(user, email)
    if (!success) {
      return res.status(409).json({ errors: [err] })
    }
    return res.status(204).end()
  }

  /**
   * Updates the authenticated user's password
   */
  @Put('/me/password', [
    authenticate({ allowedRoles: ALLOWED_ROLES_ANY }),
    validators.checkPassword,
    resolveErrors,
  ])
  async changeUserPassword(
    req: Request<{}, unknown, ChangePasswordRequest>,
    res: Response
  ) {
    const user = req.user!.id
    const { password } = req.body
    await this.userService.changeUserPassword(user, password)
    return res.status(204).end()
  }

  /**
   * Deletes a user
   */
  @Delete('/me', [authenticate({ allowedRoles: ALLOWED_ROLES_ANY })])
  async deleteUser(req: Request, res: Response) {
    const userId = req.user!.id
    await this.userService.deleteUser(userId)
    return res.status(204).end()
  }

  /**
   * Returns a user by their id without their email, password, or registration date
   * TODO: change omission of date to omission of results (not sure why I omitted date - not really sensitive)
   */
  @Get('/:id')
  async getUserById(
    req: Request<UserParams>,
    res: Response<PublicUserResponse>
  ) {
    const userData = await this.userService.getPublicUserById(req.params.id)
    if (userData == null) {
      return res.status(404).end()
    }
    return res.json(userData)
  }

  /**
   * Authorizes a user
   */
  @Post('/auth', [
    check('username', 'Please enter your username.').isLength({
      min: 1,
      max: 50,
    }),
    check('password', 'Please enter your password.').isLength({
      min: 1,
      max: 50,
    }),
    resolveErrors,
  ])
  async authorizeUser(
    req: Request<{}, TokenResponse, AuthorizeUserRequest>,
    res: Response
  ) {
    const { username, password } = req.body
    const [token, err] = await this.userService.authorizeUser(
      username,
      password
    )
    if (token == null) {
      return res.status(400).json({ errors: [err] })
    }

    return res.json({ token })
  }

  /**
   * Registers a user
   */
  @Post('/', [
    validators.checkUsername,
    validators.checkEmail,
    validators.checkPassword,
    resolveErrors,
  ])
  async registerUser(
    req: Request<{}, TokenResponse, RegisterUserRequest>,
    res: Response
  ) {
    const { username, email, password, role } = req.body
    const [token, errors] = await this.userService.registerUser({
      username,
      email,
      password,
      role,
    })

    if (token == null) {
      if (errors != null) {
        return res.status(409).json({ errors: [...errors] })
      } else {
        return res.status(400).end()
      }
    }

    return res.json({ token })
  }
}
