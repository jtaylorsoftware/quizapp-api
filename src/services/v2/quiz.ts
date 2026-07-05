import Quiz, {
  QuizForm,
  QuizListing,
  QuizType,
  QuizUploadData,
  QuizWithAllowedUsernames,
} from 'models/quiz'

import { IQuizRepository } from 'repositories/quiz'
import { IResultRepository } from 'repositories/result'
import { IUserRepository } from 'repositories/user'

import { Service } from 'express-di'
import { isValidExpiration } from 'middleware/validation/quiz'
import { Question } from 'models/questiontypes'
import { ObjectId, WithId } from 'mongodb'
import {
  NotFoundError,
  PermissionError,
  ServiceInvariantError,
  ValidationError,
} from 'services/v2/errors'

/**
 * Provides access to quizzes in listing and full format, and
 * methods for creating, updating, and deleting quizzes.
 */
export abstract class IQuizServiceV2 {
  /**
   * Gets all {@link Quiz quizzes} created by `userId` as listings format.
   *
   * @return A list of quizzes created by the user.
   */
  abstract getQuizzesByUserAsListing(userId: string): Promise<QuizListing[]>

  /**
   * Gets all {@link Quiz quizzes} created by `userId` in full format but
   * with `allowedUser` ids converted to usernames.
   *
   * @return A list of quizzes created by the user.
   */
  abstract getFullQuizzesByUser(
    userId: string
  ): Promise<QuizWithAllowedUsernames[]>

  /**
   * Gets a single {@link QuizListing} by its `quizId`.
   *
   * @throws ServiceError If the user does not own the quiz.
   *
   * @return The listing for the Quiz, if it exists and `ownerId` is actually the owner, or
   * `null` if the Quiz doesn't exist.
   */
  abstract getQuizListing(
    quizId: string,
    ownerId: string
  ): Promise<QuizType<'listing'> | null>

  /**
   * Gets a single {@link QuizWithAllowedUsernames} by its `quizId`.
   *
   * @throws ServiceError If the user does not own the quiz.
   *
   * @return The listing for the Quiz, if it exists and `ownerId` is actually the owner, or
   * `null` if the Quiz doesn't exist.
   */
  abstract getFullQuiz(
    quizId: string,
    ownerId: string
  ): Promise<QuizType<'full'> | null>

  /**
   * Gets a {@link QuizForm} by its quiz's `quizId`.
   *
   * @throws ServiceError(403) If the user does not have permission to view the quiz.
   *
   * @return The form for the Quiz, if it exists, or  `null` if the Quiz doesn't exist.
   */
  abstract getQuizForm(quizId: string, userId: string): Promise<QuizForm | null>

  /**
   * Creates and saves a new Quiz.
   *
   * @throws ServiceError(400) if the user identified by `userId` does not exist.
   *
   * @param quizData The data for the new Quiz.
   * @param userId The user to identify as the Quiz owner.
   */
  abstract createQuiz(
    quizData: QuizUploadData,
    userId: string
  ): Promise<ObjectId>

  /**
   * Adds a result to the list of quiz results
   * @param quizId
   * @param resultId
   */
  abstract addResult(
    quizId: string | ObjectId,
    resultId: string | ObjectId
  ): Promise<void>

  /**
   * Removes a result from the quiz's list of results.
   * @param quizId
   * @param resultId
   */
  abstract removeResult(
    quizId: string | ObjectId,
    resultId: string | ObjectId
  ): Promise<void>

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
  abstract updateQuiz(
    quizId: string,
    userId: string,
    edits: QuizUploadData
  ): Promise<ValidationError[]>

  /**
   * Deletes a quiz by id
   *
   * @throws ServiceError(404) if the Quiz doesn't exist
   *
   * @throws ServiceError(403) if the request user doesn't own the quiz.
   */
  abstract deleteQuiz(quizId: string, userId: string): Promise<void>
}

@Service()
export default class QuizServiceV2 extends IQuizServiceV2 {
  constructor(
    private quizRepo: IQuizRepository,
    private userRepo: IUserRepository,
    private resultsRepo: IResultRepository
  ) {
    super()
  }

  async getQuizzesByUserAsListing(userId: string): Promise<QuizListing[]> {
    return Promise.all(
      (await this.quizRepo.findByUserId(userId)).map(
        this.convertQuizToListing,
        this
      )
    )
  }

  async getFullQuizzesByUser(
    userId: string
  ): Promise<QuizWithAllowedUsernames[]> {
    return Promise.all(
      (await this.quizRepo.findByUserId(userId)).map(
        this.convertQuizAllowedUsers,
        this
      )
    )
  }

  async getQuizListing(
    quizId: string,
    ownerId: string
  ): Promise<QuizType<'listing'> | null> {
    const quiz = await this.getQuizIfOwner(quizId, ownerId)

    if (quiz == null) {
      return null
    }

    return this.convertQuizToListing(quiz)
  }

  async getFullQuiz(
    quizId: string,
    ownerId: string
  ): Promise<QuizType<'full'> | null> {
    const quiz = await this.getQuizIfOwner(quizId, ownerId)
    if (quiz == null) {
      return null
    }

    return this.convertQuizAllowedUsers(quiz)
  }

  private async convertQuizAllowedUsers(
    quiz: Quiz
  ): Promise<QuizWithAllowedUsernames> {
    const allowedUsernames = await this.userRepo.getUsernames(quiz.allowedUsers)

    return {
      ...quiz,
      allowedUsers: allowedUsernames,
      resultsCount: quiz.results.length,
      questionCount: quiz.questions?.length,
    }
  }

  private convertQuizToListing(quiz: Quiz): QuizListing {
    const { questions, results, allowedUsers, ...rest } = quiz

    return {
      ...rest,
      resultsCount: results.length,
      questionCount: questions?.length,
    }
  }

  async getQuizForm(quizId: string, userId: string): Promise<QuizForm | null> {
    const quiz = await this.quizRepo.findById(quizId)
    if (quiz == null) {
      return null
    }

    if (!this.canUserViewQuiz(userId, quiz)) {
      throw new PermissionError('You do not have permission to view this quiz')
    }

    return this.convertToForm(quiz)
  }

  async createQuiz(
    quizData: QuizUploadData,
    userId: string
  ): Promise<ObjectId> {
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

    const quizId = await this.quizRepo.insert(
      new Quiz(
        user._id,
        title,
        expiration,
        isPublic,
        questions,
        allowedUserIds,
        showCorrectAnswers,
        allowMultipleResponses,
        publishResults
      )
    )

    await this.userRepo.addQuiz(user._id, quizId)

    return quizId
  }

  async addResult(
    quizId: string | ObjectId,
    resultId: string | ObjectId
  ): Promise<void> {
    await this.quizRepo.addResult(quizId, resultId)
  }

  async removeResult(
    quizId: string | ObjectId,
    resultId: string | ObjectId
  ): Promise<void> {
    await this.quizRepo.removeResult(quizId, resultId)
  }

  async updateQuiz(
    quizId: string,
    userId: string,
    edits: QuizUploadData
  ): Promise<ValidationError[]> {
    const original = await this.quizRepo.findById(quizId)
    if (!original) {
      throw new NotFoundError('Quiz could not be found')
    }

    if (!QuizServiceV2.userOwnsQuiz(userId, original)) {
      throw new PermissionError('You do not have permission to edit this quiz')
    }

    const validationErrors = QuizServiceV2.validateQuizEdits(edits, original)
    if (validationErrors.length !== 0) {
      return validationErrors
    }

    const allowedUsers = new Set(
      await this.userRepo.getUserIds(edits.allowedUsers || [])
    )

    // Merge user IDs from existing results with the edit's IDs so
    // the edit cannot remove users that have already taken quiz.
    for (const resultId of original.results) {
      const result = await this.resultsRepo.findById(resultId)
      if (result != null) {
        const user = await this.userRepo.findById(result.user)
        if (user != null) {
          allowedUsers.add(user._id as ObjectId)
        }
      }
    }

    await this.quizRepo.update(quizId, {
      ...edits,
      allowedUsers: [...allowedUsers],
    })

    return []
  }

  async deleteQuiz(quizId: string, userId: string): Promise<void> {
    const quiz = await this.quizRepo.findById(quizId)

    if (!quiz) {
      throw new NotFoundError('Quiz could not be found')
    }

    if (!QuizServiceV2.userOwnsQuiz(userId, quiz)) {
      throw new PermissionError(
        'You do not have permission to delete this quiz'
      )
    }

    // Clean up references to this quiz in results
    for (const resultId of quiz.results) {
      const result = await this.resultsRepo.findById(resultId)

      if (result) {
        await this.resultsRepo.delete(resultId)
        await this.userRepo.removeResult(result.user, resultId)
      }
    }

    // Remove the quiz from the user's quizzes so they can't try to access it
    await this.userRepo.removeQuiz(quiz.user, quizId)

    await this.quizRepo.delete(quizId)
  }

  private async getQuizIfOwner(
    quizId: string,
    userId: string
  ): Promise<Quiz | null> {
    const quiz = await this.quizRepo.findById(quizId)
    if (quiz == null) {
      return null
    }
    const isQuizOwner = userId === quiz.user.toString()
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
      quiz.user.toString() === userId ||
      quiz.allowedUsers.some((id: ObjectId) => id.equals(userId))
    )
  }

  private static userOwnsQuiz(userId: string, quiz: WithId<Quiz>) {
    return quiz.user.equals(userId)
  }

  /**
   * Converts a Quiz to a QuizForm by removing extra data that users shouldn't see,
   * such as the "correctAnswer" value so that users can't cheat by inspecting the object
   * or obtain sensitive data.
   *
   * @throws ServiceError with code 500 if the Quiz is malformed (has zero questions).
   */
  private async convertToForm(quiz: WithId<Quiz>): Promise<QuizForm> {
    const {
      user,
      allowedUsers,
      showCorrectAnswers,
      allowMultipleResponses,
      isPublic,
      results,
      questions,
      ...form
    } = quiz

    const quizForm: QuizForm = { ...form }

    if (questions.length === 0) {
      throw new ServiceInvariantError('Quiz has no questions')
    }

    quizForm.questions = new Array(questions.length)

    for (let i = 0; i < quizForm.questions.length; ++i) {
      const { correctAnswer, ...question } = questions[i]
      quizForm.questions[i] = question
    }

    // Return the quiz creator's username as part of the form because this
    // data is intended for users rather than the server
    const [username] = await this.userRepo.getUsernames([quiz.user])

    quizForm.user = username

    return quizForm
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
    edits: QuizUploadData,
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
        QuizServiceV2.questionsCompatible(question, edits.questions[ind])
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
