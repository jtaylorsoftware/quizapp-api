import { Request, Response } from 'express'
import { query } from 'express-validator'

import authenticate from 'middleware/auth'
import resolveErrors from 'middleware/validation/resolve-errors-v2'
import * as validators from 'middleware/validation/result'

import { Controller, Get, Post } from 'express-di'

import { formatErrorResponse } from 'errors/response'
import { ResultType } from 'models/result'
import { IResultServiceV2 } from 'services/v2/result'
import { ALLOWED_ROLES_ANY } from 'models/user'

@Controller({
  root: '/api/v2/results',
})
export default class ResultControllerV2 {
  constructor(private resultService: IResultServiceV2) {}

  /**
   * Gets a user's or all results for a quiz as listings or full
   */
  @Get('/', [
    authenticate({ allowedRoles: ALLOWED_ROLES_ANY }),
    query('format', 'Valid formats: listing, full')
      .custom((format) => format === 'listing' || format === 'full')
      .optional(),
    query('quiz', 'Quiz id is required').exists(),
    query('user').exists().optional(),
    resolveErrors,
  ])
  async getResult(req: Request, res: Response) {
    const { id: userId } = req.user!
    const { format, user: queryUser, quiz: quizId } = req.query
    const requestUser = userId
    if (
      !(typeof quizId === 'string') ||
      (queryUser != null && !(typeof queryUser === 'string'))
    ) {
      return res
        .status(400)
        .json(formatErrorResponse([{ message: 'Query parameters must be strings' }]))
    }

    if (!queryUser) {
      // No user specified in query, so return all for quiz if user owns quiz
      let results: ResultType<'full'>[] | ResultType<'listing'>[] // must be list of same type
      if (!format || format === 'full') {
        results = await this.resultService.getAllFullResultsForQuiz(
          quizId,
          requestUser
        )
      } else {
        results = await this.resultService.getAllResultListingForQuiz(
          quizId,
          requestUser
        )
      }
      return res.json({ results })
    }

    // User and quiz both specified, so return a single result for that user
    let result: ResultType<'full' | 'listing'> | null
    if (!format || format === 'full') {
      result = await this.resultService.getFullUserResultForQuiz(
        queryUser,
        quizId,
        requestUser
      )
    } else {
      result = await this.resultService.getUserResultListingForQuiz(
        queryUser,
        quizId,
        requestUser
      )
    }

    if (result == null) {
      return res.status(404).end()
    }

    return res.json(result)
  }

  /**
   * Posts a response to a quiz
   */
  @Post('/', [
    authenticate({ allowedRoles: ALLOWED_ROLES_ANY }),
    validators.checkAnswers,
    query('quiz', 'Quiz id is required').exists(),
    resolveErrors,
  ])
  async postResult(req: Request, res: Response) {
    const { id: userId } = req.user!
    const { answers } = req.body
    const { quiz: quizId } = req.query

    if (!(typeof quizId === 'string')) {
      return res
        .status(400)
        .json(formatErrorResponse([{ field: 'quiz', message: 'Quiz id must be a string' }]))
    }

    const [resultId, errors] = await this.resultService.createResult(
      answers,
      userId,
      quizId
    )

    if (!resultId) {
      return res.status(400).json({ errors: [...errors] })
    }

    return res.json({ id: resultId })
  }
}
