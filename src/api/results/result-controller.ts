import { Request, Response } from 'express'

import { withErrorsV2 } from 'api/common/errors-v2'
import {
  getPageOptions,
  pagedFormatQuery,
} from 'api/middleware/validation/paging'
import { Format, getFormat } from 'api/middleware/validation/format'
import {
  getResultsQueryV2,
  submitResultQueryV2,
} from 'api/middleware/validation/result'

import { IdResponse, toResponseV2 } from 'application/common/dto'
import {
  QuizResultsResponseV2,
  ResultListingResponse,
  ResultResponse,
  SubmitResultRequest,
} from 'application/results/dto/result'
import ResultService from 'application/results/result-service'
import { IResultQueryService } from 'application/results/result-query-service'
import {
  ConflictError,
  DomainValidationError,
  ExpiredError,
  NotFoundError,
  PermissionError,
} from 'application/common/errors'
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
    const {
      format,
      user: queryUser,
      quiz: quizId,
    } = getResultsQueryV2.parse(req.query)
    const requestUser = userId

    if (!queryUser) {
      // No user specified in query, so return all for quiz if user owns quiz
      let results: QuizResultsResponseV2['results'] // must be list of same type
      if (format === 'full') {
        results = (
          await this.resultService.listFullResultsForQuiz(quizId, requestUser)
        ).map(toResponseV2)
      } else {
        results = (
          await this.resultService.listResultListingForQuiz(quizId, requestUser)
        ).map(toResponseV2)
      }
      const body: QuizResultsResponseV2 = { results }
      return res.json(body)
    }

    // User and quiz both specified, so return a single result for that user
    const result = await this.findResult(quizId, queryUser, requestUser, format)
    return res.json(toResponseV2(result))
  }

  /**
   * Gets a page of a quiz's results as listings or full, if the request user owns the quiz
   */
  getQuizResults = async (req: Request<{ id: string }>, res: Response) => {
    const { id: requestUser } = req.user!
    const { id: quizId } = req.params
    const { format } = pagedFormatQuery.parse(req.query)
    const pageOptions = getPageOptions(req)

    let page: Page<ResultResponse> | Page<ResultListingResponse> // must be list of same type
    if (format === 'full') {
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

  /**
   * Gets one user's result for a quiz as listing or full, if the request user
   * submitted it or owns the quiz
   */
  getQuizResult = async (
    req: Request<{ id: string; userId: string }>,
    res: Response
  ) => {
    const { id: requestUser } = req.user!
    const { id: quizId, userId } = req.params
    const format = getFormat(req)

    const result = await this.findResult(quizId, userId, requestUser, format)
    return res.json(result)
  }

  /**
   * v2 only: posts a response to a quiz. A quiz that has expired, a second response and answers
   * that don't fit the quiz's questions are all reported with status 400. v2 reports an expired
   * quiz against the field `expiration`.
   */
  submitResultV2 = withErrorsV2(
    async (
      req: Request<{}, IdResponse, SubmitResultRequest>,
      res: Response
    ) => {
      const { quiz: quizId } = submitResultQueryV2.parse(req.query)
      return res.json(await this.respondToQuiz(quizId, req))
    },
    { 400: [ExpiredError, ConflictError, DomainValidationError] },
    (err) =>
      err instanceof ExpiredError
        ? err.errors.map((error) => ({ field: 'expiration', ...error }))
        : err.errors
  )

  /**
   * Posts a response to a quiz
   */
  submitResult = async (
    req: Request<{ id: string }, IdResponse, SubmitResultRequest>,
    res: Response
  ) => {
    return res.json(await this.respondToQuiz(req.params.id, req))
  }

  /** Grades and saves the request user's answers to a quiz. */
  private async respondToQuiz(
    quizId: string,
    req: Request<object, IdResponse, SubmitResultRequest>
  ): Promise<IdResponse> {
    const { id: userId } = req.user!
    const { answers } = req.body
    const resultId = await this.resultService.createResult(
      answers,
      userId,
      quizId
    )
    return { id: resultId }
  }

  /**
   * Finds `userId`'s result for a quiz in `format`, if the request user may see it.
   *
   * @throws NotFoundError If the user has no result for the quiz.
   * @throws PermissionError If `requestUserId` neither submitted the result
   *   nor owns its quiz.
   */
  private async findResult(
    quizId: string,
    userId: string,
    requestUserId: string,
    format: Format
  ): Promise<ResultResponse | ResultListingResponse> {
    const result =
      format === 'full'
        ? await this.resultQueries.findFullByUserAndQuiz(
            userId,
            quizId,
            requestUserId
          )
        : await this.resultQueries.findListingByUserAndQuiz(
            userId,
            quizId,
            requestUserId
          )
    ResultController.assertCanView(result, requestUserId)
    return result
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
