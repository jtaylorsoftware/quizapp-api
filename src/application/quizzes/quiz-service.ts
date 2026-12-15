import Quiz from 'domain/quizzes/quiz'
import {
  CreateQuizRequest,
  EditQuizRequest,
  QuizFormResponse,
  toQuestion,
} from 'application/quizzes/dto/quiz'

import { IQuizRepository } from 'domain/quizzes/quiz-repository'
import { IResultRepository } from 'domain/results/result-repository'
import { IUserRepository } from 'domain/users/user-repository'
import { IQuizQueryService } from 'application/quizzes/quiz-query-service'

import { isValidExpiration } from 'domain/quizzes/quiz'
import { Question } from 'domain/quizzes/questiontypes'
import {
  AuthUserNotFoundError,
  ConflictError,
  NotFoundError,
  PermissionError,
  ServiceInvariantError,
  ValidationError,
} from 'application/common/errors'

/**
 * Provides quiz forms to the users allowed to answer them, and creates,
 * updates and deletes quizzes. Reads that need only the request user's id to
 * check are made by controllers straight from {@link IQuizQueryService}.
 */
export default class QuizService {
  constructor(
    private quizRepo: IQuizRepository,
    private userRepo: IUserRepository,
    private resultsRepo: IResultRepository,
    private quizQueries: IQuizQueryService
  ) {}

  /**
   * Gets a {@link QuizFormResponse} by its quiz's `quizId`.
   *
   * @throws NotFoundError If the quiz doesn't exist.
   * @throws PermissionError If the user does not have permission to view the quiz.
   * @throws ServiceInvariantError If the quiz has no questions.
   *
   * @return The form for the Quiz.
   */
  async getQuizForm(quizId: string, userId: string): Promise<QuizFormResponse> {
    const quiz = await this.quizRepo.findById(quizId)
    if (quiz == null) {
      throw new NotFoundError('Quiz could not be found')
    }

    if (!this.canUserViewQuiz(userId, quiz)) {
      throw new PermissionError('You do not have permission to view this quiz')
    }

    if (quiz.questions.length === 0) {
      throw new ServiceInvariantError('Quiz has no questions')
    }

    // The form leaves out correct answers so users can't cheat by inspecting it
    const form = await this.quizQueries.findFormById(quizId)
    if (form == null) {
      // Deleted since it was loaded above
      throw new NotFoundError('Quiz could not be found')
    }
    return form
  }

  /**
   * Creates and saves a new Quiz.
   *
   * @throws AuthUserNotFound if the user identified by `userId` does not exist.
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
      throw new AuthUserNotFoundError('Quiz owner user could not be found')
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
    const allowed = await this.userRepo.findByUsernames(allowedUsers ?? [])

    const quiz = await this.quizRepo.insert({
      user: user.id,
      title,
      expiration: new Date(expiration),
      isPublic,
      questions: questions.map(toQuestion),
      allowedUsers: allowed.map((allowedUser) => allowedUser.id),
      showCorrectAnswers: showCorrectAnswers ?? true,
      allowMultipleResponses: allowMultipleResponses ?? false,
      publishResults: publishResults ?? false,
    })
    return quiz.id
  }

  /**
   * Updates an existing quiz.
   *
   *
   * @param quizId id of quiz to update
   *
   * @param edits data to update current quiz data with
   *
   * @param userId id of the user updating the quiz
   *
   * @throws PermissionError if the user does not own the quiz.
   *
   * @throws NotFoundError if the quiz does not already exist.
   *
   * @throws ConflictError if the edits change what results were graded against, or move the
   * expiration into the past, with an error for each problem.
   */
  async updateQuiz(
    quizId: string,
    userId: string,
    edits: EditQuizRequest
  ): Promise<void> {
    const original = await this.quizRepo.findById(quizId)
    if (!original) {
      throw new NotFoundError('Quiz could not be found')
    }

    if (!QuizService.userOwnsQuiz(userId, original)) {
      throw new PermissionError('You do not have permission to edit this quiz')
    }

    const validationErrors = QuizService.validateQuizEdits(edits, original)
    if (validationErrors.length !== 0) {
      throw new ConflictError(validationErrors)
    }

    // Merge the users who already took the quiz with the edit's users so the
    // edit cannot remove them.
    const resultsForQuiz = await this.resultsRepo.findByQuizId(quizId)
    const [allowed, responders] = await Promise.all([
      this.userRepo.findByUsernames(edits.allowedUsers ?? []),
      this.userRepo.findByIds(resultsForQuiz.map((result) => result.user)),
    ])
    const allowedUsers = new Set(
      [...allowed, ...responders].map((user) => user.id)
    )

    await this.quizRepo.update(quizId, {
      title: edits.title,
      expiration: new Date(edits.expiration),
      isPublic: edits.isPublic,
      publishResults: edits.publishResults,
      questions: edits.questions.map(toQuestion),
      allowedUsers: [...allowedUsers],
    })
  }

  /**
   * Deletes a quiz by id
   *
   * @throws NotFoundError if the Quiz doesn't exist
   *
   * @throws PermissionError if the request user doesn't own the quiz.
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

  /**
   * Decides whether a user may view a quiz's form. Takes the entity, not a response, because
   * `allowedUsers` holds ids there, while responses show usernames.
   *
   * @param userId The id of the user asking to see the quiz
   * @param quiz The quiz they asked for
   * @returns `true` if the quiz is public, `userId` owns it, or `userId` is an allowed user
   */
  private canUserViewQuiz(userId: string, quiz: Quiz): boolean {
    return (
      quiz.isPublic ||
      QuizService.userOwnsQuiz(userId, quiz) ||
      quiz.allowedUsers.includes(userId)
    )
  }

  /**
   * Decides whether a user owns a quiz, before changing or deleting it. It returns a boolean
   * rather than throwing, because its callers throw their own, more specific
   * {@link PermissionError}.
   *
   * @param userId The id of the user asking to change the quiz
   * @param quiz The quiz they want to change
   * @returns `true` if `userId` owns the quiz
   */
  private static userOwnsQuiz(userId: string, quiz: Quiz): boolean {
    return quiz.user === userId
  }

  /**
   * Determines if two questions are compatible with each other.
   * Questions are compatible when they have the same type and any immutable
   * data (such as number of answers) have not been changed. Results already submitted were
   * graded against the original question, so changing these would make their scores wrong.
   *
   * @param q1 The question as it is saved
   * @param q2 The edited question at the same position
   * @returns `true` if `q2` keeps the type, correct answer and (for multiple choice) the number
   *   of answers of `q1`
   */
  private static questionsCompatible(q1: Question, q2: Question): boolean {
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
   * Validates edits to a Quiz, returning any errors in the process. These rules depend on the
   * saved quiz, so the request validators can't check them. They're collected rather than thrown
   * one at a time so the client learns about every problem in one response.
   *
   * @param edits The edited quiz, already through the request validators
   * @param original The quiz as it is saved
   * @returns The errors found; empty if the edits may be saved
   */
  private static validateQuizEdits(
    edits: EditQuizRequest,
    original: Quiz
  ): ValidationError[] {
    const errors = []

    const expiration = new Date(edits.expiration)
    if (
      !isValidExpiration(expiration) &&
      expiration.getTime() !== original.expiration.getTime()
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
