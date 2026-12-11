import Quiz from 'domain/quizzes/quiz'
import Saved from 'domain/common/saved'
import {
  CreateQuizRequest,
  EditQuizRequest,
  QuizFormResponse,
  QuizListingResponse,
  QuizResponse,
  toQuestion,
  toQuizFormResponse,
  toQuizListingResponse,
  toQuizResponse,
} from 'application/quizzes/dto/quiz'

import { IQuizRepository } from 'persistence/quizzes/quiz'
import { IResultRepository } from 'persistence/results/result'
import { IUserRepository } from 'persistence/users/user-repository'
import { Page, PageOptions } from 'application/common/paging'

import { isValidExpiration } from 'api/middleware/validation/quiz'
import { Question } from 'domain/quizzes/questiontypes'
import {
  NotFoundError,
  PermissionError,
  ServiceInvariantError,
  ValidationError,
} from 'application/common/errors'

/**
 * Provides access to quizzes in listing and full format, and
 * methods for creating, updating, and deleting quizzes.
 */
export default class QuizService {
  constructor(
    private quizRepo: IQuizRepository,
    private userRepo: IUserRepository,
    private resultsRepo: IResultRepository
  ) {}

  /**
   * Gets one page of {@link Quiz quizzes} created by `userId` as listings format,
   * newest first.
   *
   * @return A page of quizzes created by the user.
   */
  async getQuizzesByUserAsListing(
    userId: string,
    opts?: PageOptions
  ): Promise<Page<QuizListingResponse>> {
    const page = await this.quizRepo.findPageByUserId(userId, opts)
    const items = await Promise.all(
      page.items.map(this.convertQuizToListing, this)
    )
    return { ...page, items }
  }

  /**
   * Gets one page of {@link Quiz quizzes} created by `userId` in full format but
   * with `allowedUser` ids converted to usernames, newest first.
   *
   * @return A page of quizzes created by the user.
   */
  async getFullQuizzesByUser(
    userId: string,
    opts?: PageOptions
  ): Promise<Page<QuizResponse>> {
    const page = await this.quizRepo.findPageByUserId(userId, opts)
    const items = await Promise.all(
      page.items.map(this.convertToFullQuiz, this)
    )
    return { ...page, items }
  }

  /**
   * Gets a single {@link QuizListingResponse} by its `quizId`.
   *
   * @throws ServiceError If the user does not own the quiz.
   *
   * @return The listing for the Quiz, if it exists and `ownerId` is actually the owner, or
   * `null` if the Quiz doesn't exist.
   */
  async getQuizListing(
    quizId: string,
    ownerId: string
  ): Promise<QuizListingResponse | null> {
    const quiz = await this.getQuizIfOwner(quizId, ownerId)

    if (quiz == null) {
      return null
    }

    return this.convertQuizToListing(quiz)
  }

  /**
   * Gets a single {@link QuizResponse} by its `quizId`.
   *
   * @throws ServiceError If the user does not own the quiz.
   *
   * @return The listing for the Quiz, if it exists and `ownerId` is actually the owner, or
   * `null` if the Quiz doesn't exist.
   */
  async getFullQuiz(
    quizId: string,
    ownerId: string
  ): Promise<QuizResponse | null> {
    const quiz = await this.getQuizIfOwner(quizId, ownerId)
    if (quiz == null) {
      return null
    }

    return this.convertToFullQuiz(quiz)
  }

  /**
   * Gets all {@link Quiz quizzes} created by `userId` as listings format.
   * Unlike {@link getQuizzesByUserAsListing}, the list isn't paged.
   *
   * @return All quizzes created by the user.
   */
  async listQuizzesByUserAsListing(
    userId: string
  ): Promise<QuizListingResponse[]> {
    const quizzes = await this.quizRepo.findByUserId(userId)
    return Promise.all(quizzes.map(this.convertQuizToListing, this))
  }

  /**
   * Gets all {@link Quiz quizzes} created by `userId` in full format but with
   * `allowedUser` ids converted to usernames. Unlike
   * {@link getFullQuizzesByUser}, the list isn't paged.
   *
   * @return All quizzes created by the user.
   */
  async listFullQuizzesByUser(userId: string): Promise<QuizResponse[]> {
    const quizzes = await this.quizRepo.findByUserId(userId)
    return Promise.all(quizzes.map(this.convertToFullQuiz, this))
  }

  /**
   * Gets the ids of all results submitted for a quiz, oldest first. Callers
   * must check the request user may see the quiz first.
   */
  async getResultIdsForQuiz(quizId: string): Promise<string[]> {
    return this.resultsRepo.findIdsByQuizId(quizId)
  }

  private async convertToFullQuiz(quiz: Saved<Quiz>): Promise<QuizResponse> {
    const [allowedUsernames, resultsCount] = await Promise.all([
      this.userRepo.getUsernames(quiz.allowedUsers),
      this.resultsRepo.getResultCountForQuiz(quiz.id),
    ])
    return toQuizResponse(quiz, resultsCount, allowedUsernames)
  }

  private async convertQuizToListing(
    quiz: Saved<Quiz>
  ): Promise<QuizListingResponse> {
    const resultsCount = await this.resultsRepo.getResultCountForQuiz(quiz.id)
    return toQuizListingResponse(quiz, resultsCount)
  }

  /**
   * Gets a {@link QuizFormResponse} by its quiz's `quizId`.
   *
   * @throws ServiceError(403) If the user does not have permission to view the quiz.
   *
   * @return The form for the Quiz, if it exists, or  `null` if the Quiz doesn't exist.
   */
  async getQuizForm(
    quizId: string,
    userId: string
  ): Promise<QuizFormResponse | null> {
    const quiz = await this.quizRepo.findById(quizId)
    if (quiz == null) {
      return null
    }

    if (!this.canUserViewQuiz(userId, quiz)) {
      throw new PermissionError('You do not have permission to view this quiz')
    }

    return this.convertToForm(quiz)
  }

  /**
   * Creates and saves a new Quiz.
   *
   * @throws ServiceError(400) if the user identified by `userId` does not exist.
   *
   * @param quizData The data for the new Quiz.
   * @param userId The user to identify as the Quiz owner.
   */
  async createQuiz(
    quizData: CreateQuizRequest,
    userId: string
  ): Promise<string> {
    const user = await this.userRepo.findById(userId)
    if (user == null) {
      throw new ServiceInvariantError('Quiz owner user could not be found')
    }

    const {
      title,
      expiration,
      isPublic,
      questions,
      allowedUsers,
      showCorrectAnswers,
      allowMultipleResponses,
      publishResults,
    } = quizData
    const allowedUserIds = await this.userRepo.getUserIds(allowedUsers ?? [])

    return this.quizRepo.insert({
      user: user.id,
      title,
      expiration,
      isPublic,
      questions: questions.map(toQuestion),
      allowedUsers: allowedUserIds,
      showCorrectAnswers: showCorrectAnswers ?? true,
      allowMultipleResponses: allowMultipleResponses ?? false,
      publishResults: publishResults ?? false,
    })
  }

  /**
   * Updates an existing quiz. If there are {@link ValidationError} that would cause a conflict,
   * this returns the errors instead of updating.
   *
   *
   * @param quizId id of quiz to update
   *
   * @param edits data to update current quiz data with
   *
   * @param userId id of the user updating the quiz
   *
   * @throws ServiceError(403) if the user does not own the quiz.
   *
   * @throws ServiceError(404) if the quiz does not already exist.
   *
   * @returns List of errors when updating the quiz.
   */
  async updateQuiz(
    quizId: string,
    userId: string,
    edits: EditQuizRequest
  ): Promise<ValidationError[]> {
    const original = await this.quizRepo.findById(quizId)
    if (!original) {
      throw new NotFoundError('Quiz could not be found')
    }

    if (!QuizService.userOwnsQuiz(userId, original)) {
      throw new PermissionError('You do not have permission to edit this quiz')
    }

    const validationErrors = QuizService.validateQuizEdits(edits, original)
    if (validationErrors.length !== 0) {
      return validationErrors
    }

    const allowedUsers = new Set(
      await this.userRepo.getUserIds(edits.allowedUsers || [])
    )

    // Merge user IDs from existing results with the edit's IDs so
    // the edit cannot remove users that have already taken quiz.
    const resultsForQuiz = await this.resultsRepo.findAllByQuizId(quizId)
    for (const result of resultsForQuiz) {
      const user = await this.userRepo.findById(result.user)
      if (user != null) {
        allowedUsers.add(user.id)
      }
    }

    await this.quizRepo.update(quizId, {
      title: edits.title,
      expiration: edits.expiration,
      isPublic: edits.isPublic,
      publishResults: edits.publishResults,
      questions: edits.questions.map(toQuestion),
      allowedUsers: [...allowedUsers],
    })

    return []
  }

  /**
   * Deletes a quiz by id
   *
   * @throws ServiceError(404) if the Quiz doesn't exist
   *
   * @throws ServiceError(403) if the request user doesn't own the quiz.
   */
  async deleteQuiz(quizId: string, userId: string): Promise<void> {
    const quiz = await this.quizRepo.findById(quizId)

    if (!quiz) {
      throw new NotFoundError('Quiz could not be found')
    }

    if (!QuizService.userOwnsQuiz(userId, quiz)) {
      throw new PermissionError(
        'You do not have permission to delete this quiz'
      )
    }

    await this.resultsRepo.deleteByQuizId(quizId)
    await this.quizRepo.delete(quizId)
  }

  private async getQuizIfOwner(
    quizId: string,
    userId: string
  ): Promise<Saved<Quiz> | null> {
    const quiz = await this.quizRepo.findById(quizId)
    if (quiz == null) {
      return null
    }
    const isQuizOwner = userId === quiz.user
    if (!isQuizOwner) {
      throw new PermissionError(
        'You do not have permission to access this quiz'
      )
    }

    return quiz
  }

  private canUserViewQuiz(userId: string, quiz: Quiz) {
    return (
      quiz.isPublic ||
      quiz.user === userId ||
      quiz.allowedUsers.includes(userId)
    )
  }

  private static userOwnsQuiz(userId: string, quiz: Quiz) {
    return quiz.user === userId
  }

  /**
   * Converts a Quiz to a QuizFormResponse by removing extra data that users shouldn't see,
   * such as the "correctAnswer" value so that users can't cheat by inspecting the object
   * or obtain sensitive data.
   *
   * @throws ServiceError with code 500 if the Quiz is malformed (has zero questions).
   */
  private async convertToForm(quiz: Saved<Quiz>): Promise<QuizFormResponse> {
    if (quiz.questions.length === 0) {
      throw new ServiceInvariantError('Quiz has no questions')
    }

    // Return the quiz creator's username as part of the form because this
    // data is intended for users rather than the server
    const [username] = await this.userRepo.getUsernames([quiz.user])
    if (username == null) {
      throw new ServiceInvariantError('Quiz owner user could not be found')
    }

    return toQuizFormResponse(quiz, username)
  }

  /**
   * Determines if two questions are compatible with each other.
   * Questions are compatible when they have the same type and any immutable
   * data (such as number of answers) have not been changed.
   */
  private static questionsCompatible(q1: Question, q2: Question): Boolean {
    q1.type ??= 'MultipleChoice'
    q2.type ??= 'MultipleChoice'

    return (
      (q1.type === 'MultipleChoice' &&
        q2.type === 'MultipleChoice' &&
        q1.correctAnswer === q2.correctAnswer &&
        q1.answers.length === q2.answers.length) ||
      (q1.type === 'FillIn' &&
        q2.type === 'FillIn' &&
        q1.correctAnswer === q2.correctAnswer)
    )
  }

  /**
   * Validates edits to a Quiz, returning any errors in the process.
   */
  private static validateQuizEdits(
    edits: EditQuizRequest,
    original: Quiz
  ): ValidationError[] {
    const errors = []

    if (
      !isValidExpiration(edits.expiration) &&
      edits.expiration !== original.expiration
    ) {
      errors.push({
        field: 'expiration',
        message: 'Expiration must be a date and time in the future',
        value: edits.expiration,
      })
    }

    if (
      original.questions.length !== edits.questions.length ||
      !original.questions.every((question, ind) =>
        QuizService.questionsCompatible(question, edits.questions[ind])
      )
    ) {
      errors.push({
        field: 'questions',
        message:
          'Cannot change correctAnswers or number of questions for existing quiz',
      })
    }

    return errors
  }
}
