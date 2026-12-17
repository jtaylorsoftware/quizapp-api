import { Request, Response } from 'express'

import { withErrorsV2 } from 'api/common/errors-v2'
import { getFormat } from 'api/middleware/validation/format'

import { IdResponse, toResponseV2 } from 'application/common/dto'
import {
  CreateQuizRequest,
  EditQuizRequest,
  QuizFormResponse,
  QuizFormResponseV2,
  QuizListingResponse,
  QuizListingResponseV2,
  QuizResponse,
  QuizResponseV2,
  toQuizResponseV2,
} from 'application/quizzes/dto/quiz'
import QuizService from 'application/quizzes/quiz-service'
import { IQuizQueryService } from 'application/quizzes/quiz-query-service'
import {
  ConflictError,
  NotFoundError,
  PermissionError,
} from 'application/common/errors'

type QuizParams = {
  id: string
}

export default class QuizController {
  constructor(
    private quizService: QuizService,
    private quizQueries: IQuizQueryService
  ) {}

  /**
   * v2 only: returns a quiz's data as a listing or full format only if the request user
   * owns the quiz. The full format includes the ids of the quiz's results.
   */
  getQuizV2 = async (
    req: Request<QuizParams>,
    res: Response<QuizResponseV2 | QuizListingResponseV2>
  ) => {
    const { id: userId } = req.user!
    const { id: quizId } = req.params
    const format = getFormat(req)
    if (format === 'full') {
      const quiz = await this.quizQueries.findFullById(quizId)
      if (quiz == null) {
        return res.status(404).end()
      }
      QuizController.assertOwns(quiz, userId)
      const resultIds = await this.quizQueries.findResultIds(quiz.id)
      return res.json(toQuizResponseV2(quiz, resultIds))
    } else {
      const quiz = await this.quizQueries.findListingById(quizId)
      if (quiz == null) {
        return res.status(404).end()
      }
      QuizController.assertOwns(quiz, userId)
      return res.json(toResponseV2(quiz))
    }
  }

  /**
   * Returns a quiz's data as a listing or full format only if the request user
   * owns the quiz.
   */
  getQuiz = async (
    req: Request<QuizParams>,
    res: Response<QuizResponse | QuizListingResponse>
  ) => {
    const { id: userId } = req.user!
    const { id: quizId } = req.params
    const format = getFormat(req)
    if (format === 'full') {
      const quiz = await this.quizQueries.findFullById(quizId)
      if (quiz == null) {
        throw new NotFoundError('Quiz could not be found')
      }
      QuizController.assertOwns(quiz, userId)
      return res.json(quiz)
    } else {
      const quiz = await this.quizQueries.findListingById(quizId)
      if (quiz == null) {
        throw new NotFoundError('Quiz could not be found')
      }
      QuizController.assertOwns(quiz, userId)
      return res.json(quiz)
    }
  }

  /**
   * v2 only: returns a quiz as a form for a user to answer, with its id as `_id`. A missing
   * quiz is reported with status 404 and no body.
   */
  getQuizFormV2 = withErrorsV2(
    async (req: Request<QuizParams>, res: Response<QuizFormResponseV2>) => {
      const { id: userId } = req.user!
      const { id: quizId } = req.params
      const form = await this.quizService.getQuizForm(quizId, userId)
      return res.json(toResponseV2(form))
    },
    { 404: [NotFoundError] }
  )

  /**
   * Returns a quiz as a form for a user to answer.
   */
  getQuizForm = async (
    req: Request<QuizParams>,
    res: Response<QuizFormResponse>
  ) => {
    const { id: userId } = req.user!
    const { id: quizId } = req.params
    const form = await this.quizService.getQuizForm(quizId, userId)
    return res.json(form)
  }

  /**
   * Creates a new quiz
   */
  createQuiz = async (
    req: Request<{}, IdResponse, CreateQuizRequest>,
    res: Response<IdResponse>
  ) => {
    const { id: userId } = req.user!
    const {
      title,
      isPublic,
      questions,
      allowedUsers,
      showCorrectAnswers,
      allowMultipleResponses,
      publishResults,
    } = req.body
    const quizData: CreateQuizRequest = {
      title,
      expiration: req.body.expiration,
      isPublic,
      questions,
      allowedUsers,
      showCorrectAnswers,
      allowMultipleResponses,
      publishResults,
    }
    const quizId = await this.quizService.createQuiz(quizData, userId)
    return res.json({ id: quizId })
  }

  /**
   * v2 only: edits an existing quiz, sending the 409 errors as the service made them.
   */
  editQuizV2 = withErrorsV2(
    (req: Request<QuizParams, unknown, EditQuizRequest>, res: Response) =>
      this.editQuiz(req, res),
    { 409: [ConflictError] }
  )

  /**
   * Edits an existing quiz
   */
  editQuiz = async (
    req: Request<QuizParams, unknown, EditQuizRequest>,
    res: Response
  ) => {
    const { user } = req
    const {
      title,
      isPublic,
      publishResults,
      expiration,
      questions,
      allowedUsers,
    } = req.body
    const { id: quizId } = req.params

    const edits: EditQuizRequest = {
      title,
      expiration,
      isPublic,
      publishResults,
      questions,
      allowedUsers,
    }
    await this.quizService.updateQuiz(quizId, user!.id, edits)
    return res.status(204).end()
  }

  /**
   * Deletes a quiz
   */
  deleteQuiz = async (req: Request<QuizParams>, res: Response) => {
    const { user } = req
    const { id: quizId } = req.params

    await this.quizService.deleteQuiz(quizId, user!.id)
    return res.status(204).end()
  }

  /**
   * Checks the request user owns a quiz before it is sent. Only a quiz's owner
   * may see it in listing or full format (others get its form), and comparing
   * the owner's id is all the check needs, so it runs on the response the
   * query service returned instead of loading the quiz a second time.
   *
   * @param quiz The quiz response to check; listing and full formats both
   *   carry the owner's id in `user`
   * @param userId The id of the request user
   * @throws PermissionError If `userId` doesn't own the quiz.
   */
  private static assertOwns(quiz: { user: string }, userId: string): void {
    if (quiz.user !== userId) {
      throw new PermissionError(
        'You do not have permission to access this quiz'
      )
    }
  }
}
