import { Request, Response } from 'express'
import { query } from 'express-validator'

import { Controller, Delete, Get, Post, Put } from 'express-di'

import authenticate from 'middleware/auth'
import * as validators from 'middleware/validation/quiz'
import resolveErrors from 'middleware/validation/resolve-errors-v2'

import { IdResponse } from 'dto/v2/common'
import {
  CreateQuizRequest,
  EditQuizRequest,
  QuizFormResponse,
  QuizListingResponse,
  QuizResponse,
} from 'dto/v2/quiz'
import QuizServiceV2 from 'services/v2/quiz'
import { ALLOWED_ROLES_ANY } from 'models/user'

type QuizParams = {
  id: string
}

@Controller({
  root: '/api/v2/quizzes',
})
export default class QuizControllerV2 {
  constructor(private quizService: QuizServiceV2) {}

  /**
   * Returns a quiz's data as a listing or full format only if the request user
   * owns the quiz.
   */
  @Get('/:id', [
    authenticate({ allowedRoles: ['teacher'] }),
    query('format', 'Valid formats: listing, full')
      .custom((format) => format === 'listing' || format === 'full')
      .optional(),
    resolveErrors,
  ])
  async getQuiz(
    req: Request<QuizParams>,
    res: Response<QuizResponse | QuizListingResponse>
  ) {
    const { id: userId } = req.user!
    const { id: quizId } = req.params
    const { format } = req.query
    if (!format || format === 'full') {
      const quiz = await this.quizService.getFullQuiz(quizId, userId)
      if (quiz == null) {
        return res.status(404).end()
      } else {
        return res.json(quiz)
      }
    } else {
      const quiz = await this.quizService.getQuizListing(quizId, userId)
      if (quiz == null) {
        return res.status(404).end()
      } else {
        return res.json(quiz)
      }
    }
  }

  /**
   * Returns a quiz as a form for a user to answer.
   */
  @Get('/:id/form', [authenticate({ allowedRoles: ALLOWED_ROLES_ANY })])
  async getQuizForm(
    req: Request<QuizParams>,
    res: Response<QuizFormResponse>
  ) {
    const { id: userId } = req.user!
    const { id: quizId } = req.params
    const form = await this.quizService.getQuizForm(quizId, userId)
    if (form == null) {
      return res.status(404).end()
    } else {
      return res.json(form)
    }
  }

  /**
   * Creates a new quiz
   */
  @Post('/', [
    authenticate({ allowedRoles: ['teacher'] }),
    validators.checkTitle,
    validators.checkIsPublic,
    validators.checkPublishResults,
    validators.checkExpiration,
    validators.checkAllowedUsers,
    validators.checkQuestions,
    resolveErrors,
  ])
  async createQuiz(
    req: Request<{}, IdResponse, CreateQuizRequest>,
    res: Response<IdResponse>
  ) {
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
      expiration: new Date(req.body.expiration).toISOString(),
      isPublic,
      questions,
      allowedUsers,
      showCorrectAnswers,
      allowMultipleResponses,
      publishResults,
    }
    const quizId = await this.quizService.createQuiz(quizData, userId)
    return res.json({ id: quizId.toHexString() })
  }

  /**
   * Edits an existing quiz
   */
  @Put('/:id/edit', [
    authenticate({ allowedRoles: ['teacher'] }),
    validators.checkTitle,
    validators.checkIsPublic,
    validators.checkPublishResults,
    validators.checkAllowedUsers,
    validators.checkQuestions,
    resolveErrors,
  ])
  async editQuiz(req: Request<QuizParams, unknown, EditQuizRequest>, res: Response) {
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
    const errors = await this.quizService.updateQuiz(quizId, user!.id, edits)
    if (errors.length === 0) {
      return res.status(204).end()
    } else {
      return res.status(409).json({ errors })
    }
  }

  /**
   * Deletes a quiz
   */
  @Delete('/:id', [authenticate({ allowedRoles: ['teacher'] })])
  async deleteQuiz(
    req: Request<QuizParams>,
    res: Response
  ) {
    const { user } = req
    const { id: quizId } = req.params

    await this.quizService.deleteQuiz(quizId, user!.id)
    return res.status(204).end()
  }
}
