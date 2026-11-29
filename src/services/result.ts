import {
  FillInGradedAnswer,
  GradedAnswer,
  MultipleChoiceGradedAnswer,
} from 'models/answertypes'
import { FillInQuestion, MultipleChoiceQuestion } from 'models/questiontypes'
import Quiz from 'models/quiz'
import Result from 'models/result'
import {
  AnswerDto,
  ResultConvertOptions,
  ResultListingResponse,
  ResultNames,
  ResultResponse,
  toResultListingResponse,
  toResultResponse,
} from 'dto/result'
import moment from 'moment'
import { ObjectId, WithId } from 'mongodb'
import { IQuizRepository } from 'repositories/quiz'
import { IResultRepository } from 'repositories/result'
import { IUserRepository } from 'repositories/user'
import { Page, PageOptions } from 'repositories/paging'
import {
  NotFoundError,
  PermissionError,
  ServiceInvariantError,
  ValidationError,
} from 'services/errors'

/**
 * Provides access to quiz results associated with users and quizzes,
 * and the ability to grade quizzes and create a result.
 */
export default class ResultService {
  constructor(
    private quizRepo: IQuizRepository,
    private resultRepo: IResultRepository,
    private userRepo: IUserRepository
  ) {}

  /**
   * Gets one page of {@link Result quiz results} for the user with id `userId`,
   * newest first, as listings.
   *
   * @return A page of quiz results for the user.
   */
  async getAllResultsByUserAsListing(
    userId: string,
    requestUserId: string,
    opts?: PageOptions
  ): Promise<Page<ResultListingResponse>> {
    const page = await this.resultRepo.findPageByUserId(userId, opts)
    const items = await Promise.all(
      page.items
        .filter((result) => this.canUserViewResult(requestUserId, result))
        .map(async (result) => {
          const [names, quiz] = await this.getNamesAndQuizForResult(result)
          return toResultListingResponse(result, names, {
            redact: !quiz.publishResults,
          })
        })
    )
    return { ...page, items }
  }

  /**
   * Gets one page of {@link Result quiz results} for the user with id `userId`,
   * newest first, in full format.
   *
   * @return A page of quiz results for the user.
   */
  async getAllResultsByUserAsFull(
    userId: string,
    requestUserId: string,
    opts?: PageOptions
  ): Promise<Page<ResultResponse>> {
    const page = await this.resultRepo.findPageByUserId(userId, opts)
    const items = await Promise.all(
      page.items
        .filter((result) => this.canUserViewResult(requestUserId, result))
        .map(async (result) => {
          const [names, quiz] = await this.getNamesAndQuizForResult(result)
          return toResultResponse(result, names, {
            redact: !quiz.publishResults,
          })
        })
    )
    return { ...page, items }
  }

  /**
   * Gets all {@link Result quiz results} for the user with id `userId`, as
   * listings. Unlike {@link getAllResultsByUserAsListing}, the list isn't paged.
   *
   * @return All quiz results for the user that `requestUserId` can view.
   */
  async listResultsByUserAsListing(
    userId: string,
    requestUserId: string
  ): Promise<ResultListingResponse[]> {
    const results = await this.resultRepo.findByUserId(userId)
    return this.convertUserResults(
      results,
      requestUserId,
      toResultListingResponse
    )
  }

  /**
   * Gets all {@link Result quiz results} for the user with id `userId`, in full
   * format. Unlike {@link getAllResultsByUserAsFull}, the list isn't paged.
   *
   * @return All quiz results for the user that `requestUserId` can view.
   */
  async listResultsByUserAsFull(
    userId: string,
    requestUserId: string
  ): Promise<ResultResponse[]> {
    const results = await this.resultRepo.findByUserId(userId)
    return this.convertUserResults(results, requestUserId, toResultResponse)
  }

  /**
   * Converts a user's results, leaving out ones `requestUserId` can't view and
   * redacting scores and answers for quizzes whose results aren't published.
   */
  private async convertUserResults<T>(
    results: WithId<Result>[],
    requestUserId: string,
    convert: (
      result: WithId<Result>,
      names: ResultNames,
      options: ResultConvertOptions
    ) => T
  ): Promise<T[]> {
    return Promise.all(
      results
        .filter((result) => this.canUserViewResult(requestUserId, result))
        .map(async (result) => {
          const [names, quiz] = await this.getNamesAndQuizForResult(result)
          return convert(result, names, { redact: !quiz.publishResults })
        })
    )
  }

  /**
   * Looks up the names a result references, and the quiz it is for.
   *
   * @throws ServiceInvariantError If the result references a user or quiz that doesn't exist.
   */
  private async getNamesAndQuizForResult(
    result: Result
  ): Promise<[ResultNames, WithId<Quiz>]> {
    const [[ownerUsername], [username], quiz] = await Promise.all([
      this.userRepo.getUsernames([result.quizOwner]),
      this.userRepo.getUsernames([result.user]),
      this.quizRepo.findById(result.quiz),
    ])
    if (ownerUsername == null) {
      throw new ServiceInvariantError('Quiz owner user could not be found')
    }
    if (username == null) {
      throw new ServiceInvariantError('Result user could not be found')
    }
    if (quiz == null) {
      throw new ServiceInvariantError(
        'Result references a quiz that could not be found'
      )
    }

    return [{ username, quizTitle: quiz.title, ownerUsername }, quiz]
  }

  /**
   * Gets a single user's full quiz result for a quiz with the given id.
   *
   * @throws ServiceError(403) If `requestUserId` has insufficient permission to view the results.
   */
  async getFullUserResultForQuiz(
    userId: string,
    quizId: string,
    requestUserId: string
  ): Promise<ResultResponse | null> {
    const [result, names, quiz] = await this.getUserResultForQuiz(
      userId,
      quizId,
      requestUserId
    )
    return toResultResponse(result, names, {
      redact: !this.canSeeScore(requestUserId, quiz),
    })
  }

  /**
   * Gets a single user's quiz result listing for a quiz with the given id.
   *
   * @throws ServiceError(403) If `requestUserId` has insufficient permission to view the results.
   */
  async getUserResultListingForQuiz(
    userId: string,
    quizId: string,
    requestUserId: string
  ): Promise<ResultListingResponse | null> {
    const [result, names, quiz] = await this.getUserResultForQuiz(
      userId,
      quizId,
      requestUserId
    )
    return toResultListingResponse(result, names, {
      redact: !this.canSeeScore(requestUserId, quiz),
    })
  }

  /**
   * Finds a user's result for a quiz, checking the request user can view it.
   *
   * @throws ServiceError(404) If the result doesn't exist.
   * @throws ServiceError(403) If `requestUserId` has insufficient permission to view the result.
   */
  private async getUserResultForQuiz(
    userId: string,
    quizId: string,
    requestUserId: string
  ): Promise<[WithId<Result>, ResultNames, WithId<Quiz>]> {
    const result = await this.resultRepo.findByUserAndQuizId(userId, quizId)
    if (result == null) {
      throw new NotFoundError('Result could not be found')
    }
    if (!this.canUserViewResult(requestUserId, result)) {
      throw new PermissionError(
        'You do not have permission to view this result'
      )
    }

    const [names, quiz] = await this.getNamesAndQuizForResult(result)
    return [result, names, quiz]
  }

  /**
   * The quiz owner can always see scores; others only once results are published.
   */
  private canSeeScore(requestUserId: string, quiz: WithId<Quiz>): boolean {
    return quiz.user.toString() === requestUserId || quiz.publishResults
  }

  /**
   * Gets one page of full quiz results for a quiz with the given id, newest first.
   *
   * @throws ServiceError(403) If `requestUserId` has insufficient permission to view the results.
   */
  async getAllFullResultsForQuiz(
    quizId: string,
    requestUserId: string,
    opts?: PageOptions
  ): Promise<Page<ResultResponse>> {
    await this.assertOwnsQuiz(quizId, requestUserId)

    const page = await this.resultRepo.findPageByQuizId(quizId, opts)
    const items = await Promise.all(
      page.items.map(async (result) => {
        const [names] = await this.getNamesAndQuizForResult(result)
        return toResultResponse(result, names)
      })
    )
    return { ...page, items }
  }

  /**
   * Gets one page of quiz result listings for a quiz with the given id, newest first.
   * @throws ServiceError(403) If `requestUser` has insufficient permission to view the results.
   */
  async getAllResultListingForQuiz(
    quizId: string,
    requestUserId: string,
    opts?: PageOptions
  ): Promise<Page<ResultListingResponse>> {
    await this.assertOwnsQuiz(quizId, requestUserId)

    const page = await this.resultRepo.findPageByQuizId(quizId, opts)
    const items = await Promise.all(
      page.items.map(async (result) => {
        const [names] = await this.getNamesAndQuizForResult(result)
        return toResultListingResponse(result, names)
      })
    )
    return { ...page, items }
  }

  /**
   * Gets all full quiz results for a quiz with the given id. Unlike
   * {@link getAllFullResultsForQuiz}, the list isn't paged.
   *
   * @throws ServiceError(403) If `requestUserId` has insufficient permission to view the results.
   */
  async listFullResultsForQuiz(
    quizId: string,
    requestUserId: string
  ): Promise<ResultResponse[]> {
    await this.assertOwnsQuiz(quizId, requestUserId)

    const results = await this.resultRepo.findAllByQuizId(quizId)
    return Promise.all(
      results.map(async (result) => {
        const [names] = await this.getNamesAndQuizForResult(result)
        return toResultResponse(result, names)
      })
    )
  }

  /**
   * Gets all quiz result listings for a quiz with the given id. Unlike
   * {@link getAllResultListingForQuiz}, the list isn't paged.
   *
   * @throws ServiceError(403) If `requestUserId` has insufficient permission to view the results.
   */
  async listResultListingForQuiz(
    quizId: string,
    requestUserId: string
  ): Promise<ResultListingResponse[]> {
    await this.assertOwnsQuiz(quizId, requestUserId)

    const results = await this.resultRepo.findAllByQuizId(quizId)
    return Promise.all(
      results.map(async (result) => {
        const [names] = await this.getNamesAndQuizForResult(result)
        return toResultListingResponse(result, names)
      })
    )
  }

  /**
   * @throws ServiceError(404) If the quiz doesn't exist.
   * @throws ServiceError(403) If `requestUserId` doesn't own the quiz.
   */
  private async assertOwnsQuiz(
    quizId: string,
    requestUserId: string
  ): Promise<void> {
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
  }

  private canUserViewResult(userId: string, result: Result): boolean {
    // Ensure that the request user owns some part of the data they're requesting,
    // either the result itself or the related quiz
    const isResultOwner = result.user.toString() === userId
    const isQuizOwner = result.quizOwner.toString() === userId
    return isResultOwner || isQuizOwner
  }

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
  async createResult(
    answers: AnswerDto[],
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
      const existingResult = await this.resultRepo.findByUserAndQuizId(
        userId,
        quizId
      )
      if (existingResult != null) {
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

      return [resultId, []]
    } else {
      return [null, errors]
    }
  }

  // TODO - repeated code (also in services/quiz), extract somewhere sensible
  private canUserViewQuiz(userId: string, quiz: WithId<Quiz>) {
    return (
      quiz.isPublic ||
      quiz.user.toString() === userId ||
      quiz.allowedUsers.some((id: ObjectId) => id.equals(userId))
    )
  }
}
