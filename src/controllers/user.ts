import { Request, Response } from 'express'

import { getPageOptions } from 'middleware/validation/paging'

import { TokenResponse } from 'dto/common'
import { QuizListingResponse, QuizResponse } from 'dto/quiz'
import { ResultListingResponse, ResultResponse } from 'dto/result'
import {
  AuthorizeUserRequest,
  ChangeEmailRequest,
  ChangePasswordRequest,
  PublicUserResponse,
  RegisterUserRequest,
  UserProfileResponse,
} from 'dto/user'
import QuizService from 'services/quiz'
import ResultService from 'services/result'
import UserService from 'services/user'
import { Page } from 'repositories/paging'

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
   * Returns an authenticated user's info without sensitive info.
   */
  getUserDataV3 = async (req: Request, res: Response<UserProfileResponse>) => {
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
  getUsersQuizzesV3 = async (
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
   * Returns the user's results for all quizzes as listing or full format.
   */
  getUsersResultsV3 = async (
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
  changeUserEmailV2 = async (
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
  changeUserPasswordV2 = async (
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
  deleteUserV2 = async (req: Request, res: Response) => {
    const userId = req.user!.id
    await this.userService.deleteUser(userId)
    return res.status(204).end()
  }

  /**
   * Returns a user by their id without their email, password, or registration date
   * TODO: change omission of date to omission of results (not sure why I omitted date - not really sensitive)
   */
  getUserByIdV3 = async (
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
  authorizeUserV2 = async (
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
  registerUserV2 = async (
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
