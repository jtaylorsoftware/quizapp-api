import { Request, Response } from 'express'

import { getPageOptions } from 'api/middleware/validation/paging'

import { TokenResponse, withIdV2 } from 'application/common/dto'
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
  ChangePasswordRequest,
  PublicUserResponse,
  PublicUserResponseV2,
  RegisterUserRequest,
  toPublicUserResponseV2,
  toUserProfileResponseV2,
  UserProfileResponse,
  UserProfileResponseV2,
} from 'application/users/dto/user'
import QuizService from 'application/quizzes/quiz-service'
import ResultService from 'application/results/result-service'
import UserService from 'application/users/user-service'
import { Page } from 'application/common/paging'

type UserParams = {
  id: string
}

export default class UserController {
  constructor(
    private quizService: QuizService,
    private resultService: ResultService,
    private userService: UserService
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
    const user = await this.userService.getUserById(userId)
    if (!user) {
      return res.status(401).end()
    }
    const [quizIds, resultIds] = await Promise.all([
      this.userService.getUserQuizIds(userId),
      this.userService.getUserResultIds(userId),
    ])
    return res.json(toUserProfileResponseV2(user, quizIds, resultIds))
  }

  /**
   * Returns an authenticated user's info without sensitive info.
   */
  getUserData = async (req: Request, res: Response<UserProfileResponse>) => {
    const user = await this.userService.getUserById(req.user!.id)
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
    const { format } = req.query
    const { id: userId } = req.user!
    if (!format || format === 'full') {
      const quizzes = await this.quizService.listFullQuizzesByUser(userId)
      const withResultIds = await Promise.all(
        quizzes.map(async (quiz) =>
          toQuizResponseV2(
            quiz,
            await this.quizService.getResultIdsForQuiz(quiz.id)
          )
        )
      )
      return res.json(withResultIds)
    }
    const listings = await this.quizService.listQuizzesByUserAsListing(userId)
    return res.json(listings.map(withIdV2))
  }

  /**
   * Returns the request user's quizzes as either listing or full data.
   * By default, returns full format if no query string supplied.
   */
  getUsersQuizzes = async (
    req: Request,
    res: Response<Page<QuizResponse> | Page<QuizListingResponse>>
  ) => {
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
   * v2 only: returns all the user's results, unpaged, as listing or full format.
   */
  getUsersResultsV2 = async (
    req: Request,
    res: Response<ResultResponseV2[] | ResultListingResponseV2[]>
  ) => {
    const { format } = req.query
    const { id: userId } = req.user!
    const requestUser = userId
    let results: ResultResponseV2[] | ResultListingResponseV2[] // list must be all same type
    if (!format || format === 'full') {
      results = (
        await this.resultService.listResultsByUserAsFull(userId, requestUser)
      ).map(withIdV2)
    } else {
      results = (
        await this.resultService.listResultsByUserAsListing(userId, requestUser)
      ).map(withIdV2)
    }
    return res.json(results)
  }

  /**
   * Returns the user's results for all quizzes as listing or full format.
   */
  getUsersResults = async (
    req: Request,
    res: Response<Page<ResultResponse> | Page<ResultListingResponse>>
  ) => {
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
  changeUserEmail = async (
    req: Request<{}, unknown, ChangeEmailRequest>,
    res: Response
  ) => {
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
  changeUserPassword = async (
    req: Request<{}, unknown, ChangePasswordRequest>,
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
    const userData = await this.userService.getPublicUserById(req.params.id)
    if (userData == null) {
      return res.status(404).end()
    }
    const quizIds = await this.userService.getUserQuizIds(req.params.id)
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
    const userData = await this.userService.getPublicUserById(req.params.id)
    if (userData == null) {
      return res.status(404).end()
    }
    return res.json(userData)
  }

  /**
   * Authorizes a user
   */
  authorizeUser = async (
    req: Request<{}, TokenResponse, AuthorizeUserRequest>,
    res: Response
  ) => {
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
  registerUser = async (
    req: Request<{}, TokenResponse, RegisterUserRequest>,
    res: Response
  ) => {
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
