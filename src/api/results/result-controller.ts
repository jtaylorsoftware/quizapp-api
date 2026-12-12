import { Request, Response } from 'express'

import { getPageOptions } from 'api/middleware/validation/paging'

import { formatErrorResponse } from 'api/common/error-response'
import { IdResponse, withIdV2 } from 'application/common/dto'
import {
  QuizResultsResponseV2,
  ResultListingResponse,
  ResultResponse,
  SubmitResultRequest,
} from 'application/results/dto/result'
import ResultService from 'application/results/result-service'
import { IResultQueryService } from 'application/results/result-query-service'
import { NotFoundError, PermissionError } from 'application/common/errors'
import { Page } from 'application/common/paging'

export default class ResultController {
  constructor(
    private resultService: ResultService,
    private resultQueries: IResultQueryService
  ) {}

  /**
   * v2 only: gets a user's or all results for a quiz as listings or full. All results
   * for a quiz come back unpaged, wrapped in `{ results }`.
   */
  getResultsV2 = async (req: Request, res: Response) => {
    const { id: userId } = req.user!
    const { format, user: queryUser, quiz: quizId } = req.query
    const requestUser = userId
    if (
      !(typeof quizId === 'string') ||
      (queryUser != null && !(typeof queryUser === 'string'))
    ) {
      return res
        .status(400)
        .json(
          formatErrorResponse([{ message: 'Query parameters must be strings' }])
        )
    }

    if (!queryUser) {
      // No user specified in query, so return all for quiz if user owns quiz
      let results: QuizResultsResponseV2['results'] // must be list of same type
      if (!format || format === 'full') {
        results = (
          await this.resultService.listFullResultsForQuiz(quizId, requestUser)
        ).map(withIdV2)
      } else {
        results = (
          await this.resultService.listResultListingForQuiz(quizId, requestUser)
        ).map(withIdV2)
      }
      const body: QuizResultsResponseV2 = { results }
      return res.json(body)
    }

    // User and quiz both specified, so return a single result for that user
    let result: ResultResponse | ResultListingResponse | null
    if (!format || format === 'full') {
      result = await this.resultQueries.findFullByUserAndQuiz(
        queryUser,
        quizId,
        requestUser
      )
    } else {
      result = await this.resultQueries.findListingByUserAndQuiz(
        queryUser,
        quizId,
        requestUser
      )
    }
    ResultController.assertCanView(result, requestUser)

    return res.json(withIdV2(result))
  }

  /**
   * Gets a user's or all results for a quiz as listings or full
   */
  getResults = async (req: Request, res: Response) => {
    const { id: userId } = req.user!
    const { format, user: queryUser, quiz: quizId } = req.query
    const requestUser = userId
    if (
      !(typeof quizId === 'string') ||
      (queryUser != null && !(typeof queryUser === 'string'))
    ) {
      return res
        .status(400)
        .json(
          formatErrorResponse([{ message: 'Query parameters must be strings' }])
        )
    }

    if (!queryUser) {
      // No user specified in query, so return a page of all results for quiz if user owns quiz
      const pageOptions = getPageOptions(req)
      let page: Page<ResultResponse> | Page<ResultListingResponse> // must be list of same type
      if (!format || format === 'full') {
        page = await this.resultService.getAllFullResultsForQuiz(
          quizId,
          requestUser,
          pageOptions
        )
      } else {
        page = await this.resultService.getAllResultListingForQuiz(
          quizId,
          requestUser,
          pageOptions
        )
      }
      return res.json(page)
    }

    // User and quiz both specified, so return a single result for that user
    let result: ResultResponse | ResultListingResponse | null
    if (!format || format === 'full') {
      result = await this.resultQueries.findFullByUserAndQuiz(
        queryUser,
        quizId,
        requestUser
      )
    } else {
      result = await this.resultQueries.findListingByUserAndQuiz(
        queryUser,
        quizId,
        requestUser
      )
    }
    ResultController.assertCanView(result, requestUser)

    return res.json(result)
  }

  /**
   * Posts a response to a quiz
   */
  submitResult = async (
    req: Request<{}, IdResponse, SubmitResultRequest>,
    res: Response
  ) => {
    const { id: userId } = req.user!
    const { answers } = req.body
    const { quiz: quizId } = req.query

    if (!(typeof quizId === 'string')) {
      return res
        .status(400)
        .json(
          formatErrorResponse([
            { field: 'quiz', message: 'Quiz id must be a string' },
          ])
        )
    }

    const [resultId, errors] = await this.resultService.createResult(
      answers,
      userId,
      quizId
    )

    if (!resultId) {
      return res.status(400).json({ errors: [...errors] })
    }

    const body: IdResponse = { id: resultId }
    return res.json(body)
  }

  /**
   * Checks the request user may see a single result before it is sent. Who may
   * see it depends only on ids the result carries: the user who submitted it
   * and its quiz's owner. So the check runs on the response the query service
   * returned, after it is loaded. A missing result is reported before a
   * forbidden one.
   *
   * @param result The result the query service found, or `null` if there is
   *   none
   * @param requestUserId The id of the request user
   * @throws NotFoundError If `result` is `null`.
   * @throws PermissionError If `requestUserId` neither submitted the result
   *   nor owns its quiz.
   */
  private static assertCanView<T extends { user: string; quizOwner: string }>(
    result: T | null,
    requestUserId: string
  ): asserts result is T {
    if (result == null) {
      throw new NotFoundError('Result could not be found')
    }
    if (result.user !== requestUserId && result.quizOwner !== requestUserId) {
      throw new PermissionError(
        'You do not have permission to view this result'
      )
    }
  }
}
