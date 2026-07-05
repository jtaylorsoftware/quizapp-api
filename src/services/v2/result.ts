import async from 'async'

import { Service } from 'express-di'
import {
  Answer,
  FillInGradedAnswer,
  GradedAnswer,
  MultipleChoiceGradedAnswer,
} from 'models/answertypes'
import { FillInQuestion, MultipleChoiceQuestion } from 'models/questiontypes'
import Quiz from 'models/quiz'
import Result, {
  ResultExtras,
  ResultListing,
  ResultType,
  ResultWithExtras,
} from 'models/result'
import moment from 'moment'
import { ObjectId, WithId } from 'mongodb'
import { IQuizRepository } from 'repositories/quiz'
import { IResultRepository } from 'repositories/result'
import { IUserRepository } from 'repositories/user'
import {
  NotFoundError,
  PermissionError,
  ServiceInvariantError,
  ValidationError,
} from 'services/v2/errors'

/**
 * Provides access to quiz results associated with users and quizzes,
 * and the ability to grade quizzes and create a result.
 */
export abstract class IResultServiceV2 {
  /**
   * Gets all {@link Result quiz results} for the user with id `userId`.
   *
   * @throws ServiceError(403) If `requestUserId` has insufficient permission to view the results.
   *
   * @return A list of quiz results for the user.
   */
  abstract getAllResultsByUserAsListing(
    userId: string,
    requestUserId: string
  ): Promise<ResultType<'listing'>[]>

  /**
   * Gets all {@link Result quiz results} for the user with id `userId`.
   *
   * @throws ServiceError(403) If `requestUserId` has insufficient permission to view the results.
   *
   * @return A list of quiz results for the user.
   */
  abstract getAllResultsByUserAsFull(
    userId: string,
    requestUserId: string
  ): Promise<ResultType<'full'>[]>

  /**
   * Gets a single user's full quiz result for a quiz with the given id.
   *
   * @throws ServiceError(403) If `requestUserId` has insufficient permission to view the results.
   */
  abstract getFullUserResultForQuiz(
    userId: string,
    quizId: string,
    requestUserId: string
  ): Promise<ResultWithExtras | null>

  /**
   * Gets a single user's full quiz result for a quiz with the given id.
   *
   * @throws ServiceError(403) If `requestUserId` has insufficient permission to view the results.
   */
  abstract getUserResultListingForQuiz(
    userId: string,
    quizId: string,
    requestUserId: string
  ): Promise<ResultListing | null>

  /**
   * Gets all full quiz results for a quiz with the given id.
   *
   * @throws ServiceError(403) If `requestUserId` has insufficient permission to view the results.
   */
  abstract getAllFullResultsForQuiz(
    quizId: string,
    requestUserId: string
  ): Promise<ResultWithExtras[]>

  /**
   * Gets all quiz result listings for a quiz with the given id.
   * @throws ServiceError(403) If `requestUser` has insufficient permission to view the results.
   */
  abstract getAllResultListingForQuiz(
    quizId: string,
    requestUserId: string
  ): Promise<ResultListing[]>

  /**
   * Attempt to grade a Quiz and persist it as a Result.
   *
   * @throws ServiceError(404) if the Quiz does not exist.
   * @throws ServiceError(403) if the user represented by `userId` cannot
   * view this Quiz (not public and not in allowedUsers).
   *
   * @param answers Ungraded answers to a Quiz.
   * @param userId id of the user submitting answers.
   * @param quizId id of the Quiz being answered.
   */
  abstract createResult(
    answers: Answer[],
    userId: string,
    quizId: string
  ): Promise<[ObjectId | null, ValidationError[]]>
}

@Service()
export default class ResultServiceV2 extends IResultServiceV2 {
  constructor(
    private quizRepo: IQuizRepository,
    private resultRepo: IResultRepository,
    private userRepo: IUserRepository
  ) {
    super()
  }

  async getAllResultsByUserAsListing(
    userId: string,
    requestUserId: string
  ): Promise<ResultType<'listing'>[]> {
    const results = await this.resultRepo.findByUserId(userId)
    return Promise.all(
      results
        .filter((result) => this.canUserViewResult(requestUserId, result))
        .map(async (result) => {
          const extras = await this.getExtrasForResult(result)

          // Look up the quiz to check if results have been published
          const quiz = await this.quizRepo.findById(result.quiz)
          if (quiz == null) {
            throw new ServiceInvariantError(
              'Result references a quiz that could not be found'
            )
          }
          if (!quiz.publishResults) {
            const { answers, score, ...rest } = result
            return {
              ...rest,
              ...extras,
            }
          }

          const { answers, ...listing } = result
          return {
            ...listing,
            ...extras,
          }
        })
    )
  }

  async getAllResultsByUserAsFull(
    userId: string,
    requestUserId: string
  ): Promise<ResultType<'full'>[]> {
    const results = await this.resultRepo.findByUserId(userId)
    return Promise.all(
      results
        .filter((result) => this.canUserViewResult(requestUserId, result))
        .map(async (result) => {
          const extras = await this.getExtrasForResult(result)

          // Look up the quiz to check if results have been published
          const quiz = await this.quizRepo.findById(result.quiz)
          if (quiz == null) {
            throw new ServiceInvariantError(
              'Result references a quiz that could not be found'
            )
          }
          if (!quiz.publishResults) {
            const { answers, score, ...rest } = result
            return {
              ...rest,
              ...extras,
            }
          }

          return {
            ...result,
            ...extras,
          }
        })
    )
  }

  private async getExtrasForResult(result: Result): Promise<ResultExtras> {
    const [ownerUsername] = await this.userRepo.getUsernames([result.quizOwner])
    if (ownerUsername == null) {
      throw new ServiceInvariantError('Quiz owner user could not be found')
    }
    const [username] = await this.userRepo.getUsernames([result.user])
    if (username == null) {
      throw new ServiceInvariantError('Result user could not be found')
    }
    const quiz = await this.quizRepo.findById(result.quiz)
    if (quiz == null) {
      throw new ServiceInvariantError('Result quiz could not be found')
    }

    return {
      username,
      quizTitle: quiz.title,
      ownerUsername,
    }
  }

  async getFullUserResultForQuiz(
    userId: string,
    quizId: string,
    requestUserId: string
  ): Promise<ResultWithExtras | null> {
    const result = await this.resultRepo.findByUserAndQuizId(userId, quizId)
    if (result == null) {
      throw new NotFoundError('Result could not be found')
    }
    if (!this.canUserViewResult(requestUserId, result)) {
      throw new PermissionError(
        'You do not have permission to view this result'
      )
    }

    // Look up the quiz to check if results have been published
    const quiz = await this.quizRepo.findById(quizId)
    if (quiz == null) {
      throw new ServiceInvariantError(
        'Result exists for a quiz that could not be found'
      )
    }

    const extras = await this.getExtrasForResult(result)

    if (quiz.user.toString() !== requestUserId && !quiz.publishResults) {
      const { answers, score, ...rest } = result
      return {
        ...rest,
        ...extras,
      }
    }

    return {
      ...result,
      ...extras,
    }
  }

  async getUserResultListingForQuiz(
    userId: string,
    quizId: string,
    requestUserId: string
  ): Promise<ResultListing | null> {
    const result = await this.resultRepo.findByUserAndQuizId(userId, quizId)
    if (result == null) {
      throw new NotFoundError('Result could not be found')
    }
    if (!this.canUserViewResult(requestUserId, result)) {
      throw new PermissionError(
        'You do not have permission to view this result'
      )
    }

    // Look up the quiz to check if results have been published
    const quiz = await this.quizRepo.findById(quizId)
    if (quiz == null) {
      throw new ServiceInvariantError(
        'Result exists for a quiz that could not be found'
      )
    }

    const extras = await this.getExtrasForResult(result)

    if (quiz.user.toString() !== requestUserId && !quiz.publishResults) {
      const { answers, score, ...listing } = result
      return {
        ...listing,
        ...extras,
      }
    }

    const { answers, ...listing } = result
    return {
      ...listing,
      ...extras,
    }
  }

  async getAllFullResultsForQuiz(
    quizId: string,
    requestUserId: string
  ): Promise<ResultWithExtras[]> {
    const quiz = await this.quizRepo.findById(quizId)
    if (quiz == null) {
      throw new NotFoundError('Quiz could not be found')
    }

    // Ensure that the request user owns the quiz in order to get all results for it
    if (quiz.user.toString() !== requestUserId) {
      throw new PermissionError(
        'You do not have permission to view these results'
      )
    }

    const results = await this.resultRepo.findAllByQuizId(quizId)
    return Promise.all(
      results.map(async (result) => {
        const extras = await this.getExtrasForResult(result)
        return {
          ...result,
          ...extras,
        }
      })
    )
  }

  async getAllResultListingForQuiz(
    quizId: string,
    requestUserId: string
  ): Promise<ResultListing[]> {
    const quiz = await this.quizRepo.findById(quizId)
    if (quiz == null) {
      throw new NotFoundError('Quiz could not be found')
    }

    // Ensure that the request user owns the quiz in order to get all results for it
    if (quiz.user.toString() !== requestUserId) {
      throw new PermissionError(
        'You do not have permission to view these results'
      )
    }

    const results = await this.resultRepo.findAllByQuizId(quizId)
    return Promise.all(
      results.map(async (result) => {
        const extras = await this.getExtrasForResult(result)
        const { answers, ...listing } = result
        return {
          ...listing,
          ...extras,
        }
      })
    )
  }

  private canUserViewResult(
    userId: string,
    result: ResultType<'full' | 'listing'>
  ): Boolean {
    // Ensure that the request user owns some part of the data they're requesting,
    // either the result itself or the related quiz
    const isResultOwner = result.user.toString() === userId
    const isQuizOwner = result.quizOwner.toString() === userId
    return isResultOwner || isQuizOwner
  }

  async createResult(
    answers: Answer[],
    userId: string,
    quizId: string
  ): Promise<[ObjectId | null, ValidationError[]]> {
    const errors: ValidationError[] = []

    if (!ObjectId.isValid(userId)) {
      errors.push({
        field: 'userId',
        message: 'userId does not represent a valid id',
        value: userId,
      })
      return [null, errors]
    }

    // Check if quiz exists
    const quiz = await this.quizRepo.findById(quizId)
    if (quiz == null) {
      throw new NotFoundError('Quiz could not be found')
    }

    // Check if user has permission to view and answer quiz
    if (!this.canUserViewQuiz(userId, quiz)) {
      throw new PermissionError(
        'You do not have permission to answer this quiz'
      )
    }

    // Check if the quiz has already expired
    if (moment(quiz.expiration).diff(moment()) < 0) {
      // quiz expired
      const errors: ValidationError[] = [
        {
          field: 'expiration',
          message: 'Quiz has expired',
        },
      ]
      return [null, errors]
    }

    // Check to see if this would be the user's second time responding
    // TODO: also do this check when requesting a Form
    if (!quiz.allowMultipleResponses) {
      // This is a valid use of async.some - with no callback supplied it returns Promise
      // noinspection JSVoidFunctionReturnValueUsed
      const duplicateResult: any /* boolean */ = await async.some(
        quiz.results,
        async (resultId: ObjectId) => {
          const result = <Result>await this.resultRepo.findById(resultId)
          return result && result.user.equals(userId)
        }
      )

      if (duplicateResult) {
        errors.push({
          message: 'You already responded to this quiz.',
        })
        return [null, errors]
      }
    }

    // Ensure same number of response answers as questions
    const questions = quiz.questions
    if (answers.length !== questions.length) {
      errors.push({
        field: 'answers',
        message: `Answers length must equal questions length. Expected ${questions.length}.`,
        value: answers.length,
        expected: questions.length,
      })
      return [null, errors]
    }

    // Grade all the questions
    const gradedAnswers: GradedAnswer[] = []
    let score = 0
    for (let i = 0; i < questions.length; ++i) {
      const question = questions[i]
      question.type ??= 'MultipleChoice'

      const answer = answers[i]
      answer.type ??= 'MultipleChoice'

      // Ensure that the response answer is for this question type
      if (question.type != answer.type) {
        errors.push({
          field: 'answers',
          message: `Answer type does not match Question type. Expected ${question.type}`,
          index: i,
          value: answer.type,
          expected: question.type,
        })
        continue
      }

      // Grade the question depending on its type
      switch (answer.type) {
        case 'FillIn':
          if (answer.answer.length === 0) {
            errors.push({
              field: 'answers',
              message: `Answer text must not be empty.`,
              index: i,
              value: answer.answer.length,
            })
          } else {
            const gradedAnswer: FillInGradedAnswer = {
              type: 'FillIn',
              answer: answer.answer,
            }
            gradedAnswer.isCorrect =
              (question as FillInQuestion).correctAnswer === answer.answer
            if (gradedAnswer.isCorrect) {
              score += 1 / questions.length
            }
            gradedAnswers.push(gradedAnswer)
          }
          break
        case 'MultipleChoice':
          if (
            answer.choice >=
              (question as MultipleChoiceQuestion).answers.length ||
            answer.choice < 0
          ) {
            errors.push({
              field: 'answers',
              message: `Answer choice must be between 0 and ${
                (question as MultipleChoiceQuestion).answers.length
              }`,
              index: i,
              value: answer.choice,
            })
          } else {
            const gradedAnswer: MultipleChoiceGradedAnswer = {
              type: 'MultipleChoice',
              choice: answer.choice,
            }

            const correctAnswer = (question as MultipleChoiceQuestion)
              .correctAnswer
            gradedAnswer.isCorrect = correctAnswer === answer.choice
            if (gradedAnswer.isCorrect) {
              score += 1 / questions.length
            }
            if (quiz.showCorrectAnswers) {
              gradedAnswer.correctAnswer = correctAnswer
            }

            gradedAnswers.push(gradedAnswer)
          }
      }
    }

    // Check if there were errors encountered during grading
    // and return them instead of saving the result if so
    if (errors.length === 0) {
      const resultId = await this.resultRepo.insert(
        new Result(
          new ObjectId(userId),
          quiz._id as ObjectId,
          quiz.user,
          gradedAnswers,
          score
        )
      )

      // Also save to the user's and quiz's list of results
      await this.userRepo.addResult(userId, resultId)
      await this.quizRepo.addResult(quiz._id, resultId)

      return [resultId, []]
    } else {
      return [null, errors]
    }
  }

  // TODO - repeated code (also in services/v2/quiz), extract somewhere sensible
  private canUserViewQuiz(userId: string, quiz: WithId<Quiz>) {
    return (
      quiz.isPublic ||
      quiz.user.toString() === userId ||
      quiz.allowedUsers.some((id: ObjectId) => id.equals(userId))
    )
  }
}
