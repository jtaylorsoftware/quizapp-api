import { Request, Response } from 'express'

import { withErrorsV2 } from 'api/common/errors-v2'
import { getFormat } from 'api/middleware/validation/format'
import { getPageOptions } from 'api/middleware/validation/paging'

import { TokenResponse, toResponseV2 } from 'application/common/dto'
import {
  QuizListingResponse,
  QuizListingResponseV2,
  QuizResponse,
  QuizResponseV2,
  toQuizResponseV2,
} from 'application/quizzes/dto/quiz'
import {
  ResultListingResponse,
  ResultListingResponseV2,
  ResultResponse,
  ResultResponseV2,
} from 'application/results/dto/result'
import {
  AuthorizeUserRequest,
  ChangeEmailRequest,
  ChangeEmailRequestV2,
  ChangePasswordRequest,
  ChangePasswordRequestV2,
  PublicUserResponse,
  PublicUserResponseV2,
  RegisterUserRequest,
  toPublicUserResponseV2,
  toUserProfileResponseV2,
  UserProfileResponse,
  UserProfileResponseV2,
} from 'application/users/dto/user'
import UserService from 'application/users/user-service'
import { IQuizQueryService } from 'application/quizzes/quiz-query-service'
import { IResultQueryService } from 'application/results/result-query-service'
import { IUserQueryService } from 'application/users/user-query-service'
import { Page } from 'application/common/paging'
import {
  InvalidCredentialsError,
  NotFoundError,
} from 'application/common/errors'

type UserParams = {
  id: string
}

export default class UserController {
  constructor(
    private userService: UserService,
    private quizQueries: IQuizQueryService,
    private resultQueries: IResultQueryService,
    private userQueries: IUserQueryService
  ) {}

  /**
   * v2 only: returns an authenticated user's info without sensitive info, plus the ids
   * of their quizzes and results.
   */
  getUserDataV2 = async (
    req: Request,
    res: Response<UserProfileResponseV2>
  ) => {
    const { id: userId } = req.user!
    const user = await this.userQueries.findProfileById(userId)
    if (!user) {
      return res.status(401).end()
    }
    const [quizIds, resultIds] = await Promise.all([
      this.userQueries.findQuizIds(userId),
      this.userQueries.findResultIds(userId),
    ])
    return res.json(toUserProfileResponseV2(user, quizIds, resultIds))
  }

  /**
   * Returns an authenticated user's info without sensitive info.
   */
  getUserData = async (req: Request, res: Response<UserProfileResponse>) => {
    const user = await this.userQueries.findProfileById(req.user!.id)
    if (!user) {
      return res.status(401).end()
    }
    return res.json(user)
  }

  /**
   * v2 only: returns all the request user's quizzes, unpaged, as either listing or full
   * data. By default, returns full format if no query string supplied.
   */
  getUsersQuizzesV2 = async (
    req: Request,
    res: Response<QuizResponseV2[] | QuizListingResponseV2[]>
  ) => {
    const format = getFormat(req)
    const { id: userId } = req.user!
    if (format === 'full') {
      const quizzes = await this.quizQueries.findFullByUser(userId)
      const withResultIds = await Promise.all(
        quizzes.map(async (quiz) =>
          toQuizResponseV2(quiz, await this.quizQueries.findResultIds(quiz.id))
        )
      )
      return res.json(withResultIds)
    }
    const listings = await this.quizQueries.findListingsByUser(userId)
    return res.json(listings.map(toResponseV2))
  }

  /**
   * Returns the request user's quizzes as either listing or full data.
   * By default, returns full format if no query string supplied.
   */
  getUsersQuizzes = async (
    req: Request,
    res: Response<Page<QuizResponse> | Page<QuizListingResponse>>
  ) => {
    const format = getFormat(req)
    const { id: userId } = req.user!
    const pageOptions = getPageOptions(req)
    let quizzes: Page<QuizResponse> | Page<QuizListingResponse> // list must be all same type
    if (format === 'full') {
      quizzes = await this.quizQueries.findFullPageByUser(userId, pageOptions)
    } else {
      quizzes = await this.quizQueries.findListingPageByUser(
        userId,
        pageOptions
      )
    }
    return res.json(quizzes)
  }

  /**
   * v2 only: returns all the user's results, unpaged, as listing or full format.
   */
  getUsersResultsV2 = async (
    req: Request,
    res: Response<ResultResponseV2[] | ResultListingResponseV2[]>
  ) => {
    const format = getFormat(req)
    const { id: userId } = req.user!
    let results: ResultResponseV2[] | ResultListingResponseV2[] // list must be all same type
    if (format === 'full') {
      results = (await this.resultQueries.findFullByUser(userId)).map(
        toResponseV2
      )
    } else {
      results = (await this.resultQueries.findListingsByUser(userId)).map(
        toResponseV2
      )
    }
    return res.json(results)
  }

  /**
   * Returns the user's results for all quizzes as listing or full format.
   * Scores are left out for quizzes that don't publish their results.
   */
  getUsersResults = async (
    req: Request,
    res: Response<Page<ResultResponse> | Page<ResultListingResponse>>
  ) => {
    const format = getFormat(req)
    const { id: userId } = req.user!
    const pageOptions = getPageOptions(req)
    if (format === 'full') {
      return res.json(
        await this.resultQueries.findFullPageByUser(userId, pageOptions)
      )
    }
    return res.json(
      await this.resultQueries.findListingPageByUser(userId, pageOptions)
    )
  }

  /**
   * Returns one page of a user's results for the quizzes the authenticated
   * teacher made, as listing or full format. The route allows only teachers.
   * Nothing is left out: the teacher owns every quiz the results are for.
   */
  getResultsForUser = async (
    req: Request<UserParams>,
    res: Response<Page<ResultResponse> | Page<ResultListingResponse>>
  ) => {
    const format = getFormat(req)
    const { id: teacherId } = req.user!
    const { id: userId } = req.params
    const pageOptions = getPageOptions(req)
    if (format === 'full') {
      return res.json(
        await this.resultQueries.findFullPageByUserAndQuizOwner(
          userId,
          teacherId,
          pageOptions
        )
      )
    }
    return res.json(
      await this.resultQueries.findListingPageByUserAndQuizOwner(
        userId,
        teacherId,
        pageOptions
      )
    )
  }

  /**
   * Updates the authenticated user's email
   */
  changeUserEmail = async (
    req: Request<{}, unknown, ChangeEmailRequest>,
    res: Response
  ) => {
    const user = req.user!.id
    const { email, currentPassword } = req.body
    await this.userService.assertPassword(user, currentPassword)
    await this.userService.changeUserEmail(user, email)
    return res.status(204).end()
  }

  /**
   * v2 only: updates the authenticated user's email without asking for their password
   */
  changeUserEmailV2 = async (
    req: Request<{}, unknown, ChangeEmailRequestV2>,
    res: Response
  ) => {
    const user = req.user!.id
    const { email } = req.body
    await this.userService.changeUserEmail(user, email)
    return res.status(204).end()
  }

  /**
   * Updates the authenticated user's password
   */
  changeUserPassword = async (
    req: Request<{}, unknown, ChangePasswordRequest>,
    res: Response
  ) => {
    const user = req.user!.id
    const { password, currentPassword } = req.body
    await this.userService.assertPassword(user, currentPassword)
    await this.userService.changeUserPassword(user, password)
    return res.status(204).end()
  }

  /**
   * v2 only: updates the authenticated user's password without asking for the current one
   */
  changeUserPasswordV2 = async (
    req: Request<{}, unknown, ChangePasswordRequestV2>,
    res: Response
  ) => {
    const user = req.user!.id
    const { password } = req.body
    await this.userService.changeUserPassword(user, password)
    return res.status(204).end()
  }

  /**
   * Deletes a user
   */
  deleteUser = async (req: Request, res: Response) => {
    const userId = req.user!.id
    await this.userService.deleteUser(userId)
    return res.status(204).end()
  }

  /**
   * v2 only: returns a user by their id without their email, password, or registration
   * date, plus the ids of their quizzes.
   */
  getUserByIdV2 = async (
    req: Request<UserParams>,
    res: Response<PublicUserResponseV2>
  ) => {
    const userData = await this.userQueries.findPublicById(req.params.id)
    if (userData == null) {
      return res.status(404).end()
    }
    const quizIds = await this.userQueries.findQuizIds(req.params.id)
    return res.json(toPublicUserResponseV2(userData, quizIds))
  }

  /**
   * Returns a user by their id without their email, password, or registration date
   * TODO: change omission of date to omission of results (not sure why I omitted date - not really sensitive)
   */
  getUserById = async (
    req: Request<UserParams>,
    res: Response<PublicUserResponse>
  ) => {
    const userData = await this.userQueries.findPublicById(req.params.id)
    if (userData == null) {
      throw new NotFoundError('User could not be found')
    }
    return res.json(userData)
  }

  /**
   * v2 only: authorizes a user. A wrong username or password is reported with status 400.
   */
  authorizeUserV2 = withErrorsV2(
    (req: Request<{}, TokenResponse, AuthorizeUserRequest>, res: Response) =>
      this.authorizeUser(req, res),
    { 400: [InvalidCredentialsError] },
    // v2 said which credential was wrong
    (err, req) =>
      (err as InvalidCredentialsError).wrong === 'username'
        ? [
            {
              field: 'username',
              message: 'No matching username found.',
              value: req.body.username,
            },
          ]
        : [{ field: 'password', message: 'Invalid credentials.' }]
  )

  /**
   * Authorizes a user
   */
  authorizeUser = async (
    req: Request<{}, TokenResponse, AuthorizeUserRequest>,
    res: Response
  ) => {
    const { username, password } = req.body
    const token = await this.userService.authorizeUser(username, password)
    return res.json({ token })
  }

  /**
   * Registers a user
   */
  registerUser = async (
    req: Request<{}, TokenResponse, RegisterUserRequest>,
    res: Response
  ) => {
    const { username, email, password, role } = req.body
    const token = await this.userService.registerUser({
      username,
      email,
      password,
      role,
    })
    return res.json({ token })
  }
}
