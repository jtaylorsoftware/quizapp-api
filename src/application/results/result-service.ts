import {
  FillInGradedAnswer,
  GradedAnswer,
  MultipleChoiceGradedAnswer,
} from 'domain/results/answertypes'
import {
  FillInQuestion,
  MultipleChoiceQuestion,
} from 'domain/quizzes/questiontypes'
import Quiz from 'domain/quizzes/quiz'
import {
  AnswerDto,
  ResultListingResponse,
  ResultResponse,
} from 'application/results/dto/result'
import { IQuizRepository } from 'domain/quizzes/quiz-repository'
import { IResultRepository } from 'domain/results/result-repository'
import { IResultQueryService } from 'application/results/result-query-service'
import { Page, PageOptions } from 'application/common/paging'
import {
  ConflictError,
  DomainValidationError,
  ExpiredError,
  NotFoundError,
  PermissionError,
  ValidationError,
} from 'application/common/errors'

/**
 * Provides a quiz's results to its owner, and grades quizzes to create
 * results. Reads that need only the request user's id to check are made by
 * controllers straight from {@link IResultQueryService}.
 */
export default class ResultService {
  constructor(
    private quizRepo: IQuizRepository,
    private resultRepo: IResultRepository,
    private resultQueries: IResultQueryService
  ) {}

  /**
   * Gets one page of full quiz results for a quiz with the given id, newest first.
   *
   * @throws PermissionError If `requestUserId` has insufficient permission to view the results.
   */
  async getAllFullResultsForQuiz(
    quizId: string,
    requestUserId: string,
    opts?: PageOptions
  ): Promise<Page<ResultResponse>> {
    await this.assertOwnsQuiz(quizId, requestUserId)
    return this.resultQueries.findFullPageByQuiz(quizId, opts)
  }

  /**
   * Gets one page of quiz result listings for a quiz with the given id, newest first.
   * @throws PermissionError If `requestUser` has insufficient permission to view the results.
   */
  async getAllResultListingForQuiz(
    quizId: string,
    requestUserId: string,
    opts?: PageOptions
  ): Promise<Page<ResultListingResponse>> {
    await this.assertOwnsQuiz(quizId, requestUserId)
    return this.resultQueries.findListingPageByQuiz(quizId, opts)
  }

  /**
   * Gets all full quiz results for a quiz with the given id. Unlike
   * {@link getAllFullResultsForQuiz}, the list isn't paged.
   *
   * @throws PermissionError If `requestUserId` has insufficient permission to view the results.
   */
  async listFullResultsForQuiz(
    quizId: string,
    requestUserId: string
  ): Promise<ResultResponse[]> {
    await this.assertOwnsQuiz(quizId, requestUserId)
    return this.resultQueries.findFullByQuiz(quizId)
  }

  /**
   * Gets all quiz result listings for a quiz with the given id. Unlike
   * {@link getAllResultListingForQuiz}, the list isn't paged.
   *
   * @throws PermissionError If `requestUserId` has insufficient permission to view the results.
   */
  async listResultListingForQuiz(
    quizId: string,
    requestUserId: string
  ): Promise<ResultListingResponse[]> {
    await this.assertOwnsQuiz(quizId, requestUserId)
    return this.resultQueries.findListingsByQuiz(quizId)
  }

  /**
   * Checks that the request user owns a quiz before its results are fetched. Only a quiz's owner
   * may list all of its results, and the query service doesn't check permissions, so this runs
   * first: then a forbidden request never loads the results at all. Uses the repository because
   * the check needs only the quiz entity, not a response.
   *
   * @param quizId The id of the quiz whose results are requested
   * @param requestUserId The id of the user asking for them
   * @throws NotFoundError If the quiz doesn't exist.
   * @throws PermissionError If `requestUserId` doesn't own the quiz.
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
    if (quiz.user !== requestUserId) {
      throw new PermissionError(
        'You do not have permission to view these results'
      )
    }
  }

  /**
   * Attempt to grade a Quiz and persist it as a Result.
   *
   * @throws NotFoundError if the Quiz does not exist.
   * @throws PermissionError if the user represented by `userId` cannot
   * view this Quiz (not public and not in allowedUsers).
   * @throws ExpiredError if the Quiz has expired.
   * @throws ConflictError if the user already responded to a Quiz that allows only one response.
   * @throws DomainValidationError if the answers don't fit the Quiz's questions, with an error
   * for each problem.
   * @returns The id of the new Result.
   *
   * @param answers Ungraded answers to a Quiz.
   * @param userId id of the user submitting answers.
   * @param quizId id of the Quiz being answered.
   */
  async createResult(
    answers: AnswerDto[],
    userId: string,
    quizId: string
  ): Promise<string> {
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
    if (quiz.expiration.getTime() < Date.now()) {
      // No field: the request has no expiration, the quiz does
      throw new ExpiredError([{ message: 'Quiz has expired' }])
    }

    // Check to see if this would be the user's second time responding
    // TODO: also do this check when requesting a Form
    if (!quiz.allowMultipleResponses) {
      const existingResult = await this.resultRepo.findByUserAndQuizId(
        userId,
        quizId
      )
      if (existingResult != null) {
        throw new ConflictError([
          {
            message: 'You already responded to this quiz.',
          },
        ])
      }
    }

    // Ensure same number of response answers as questions
    const questions = quiz.questions
    if (answers.length !== questions.length) {
      throw new DomainValidationError([
        {
          field: 'answers',
          message: `Answers length must equal questions length. Expected ${questions.length}.`,
          value: answers.length,
          expected: questions.length,
        },
      ])
    }

    // Grade all the questions, collecting every problem so the client learns of them all at once
    const errors: ValidationError[] = []
    const gradedAnswers: GradedAnswer[] = []
    let score = 0
    for (let i = 0; i < questions.length; ++i) {
      const question = questions[i]
      const answer = answers[i]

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
              isCorrect:
                (question as FillInQuestion).correctAnswer === answer.answer,
            }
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
                (question as MultipleChoiceQuestion).answers.length - 1
              }`,
              index: i,
              value: answer.choice,
            })
          } else {
            const correctAnswer = (question as MultipleChoiceQuestion)
              .correctAnswer
            const gradedAnswer: MultipleChoiceGradedAnswer = {
              type: 'MultipleChoice',
              choice: answer.choice,
              isCorrect: correctAnswer === answer.choice,
              ...(quiz.showCorrectAnswers && { correctAnswer }),
            }
            if (gradedAnswer.isCorrect) {
              score += 1 / questions.length
            }

            gradedAnswers.push(gradedAnswer)
          }
      }
    }

    // Don't save a result if any answer couldn't be graded
    if (errors.length !== 0) {
      throw new DomainValidationError(errors)
    }

    const result = await this.resultRepo.insert({
      user: userId,
      quiz: quiz.id,
      quizOwner: quiz.user,
      answers: gradedAnswers,
      score,
    })
    return result.id
  }

  // TODO - repeated code (also in services/quiz), extract somewhere sensible
  /**
   * Decides whether a user may answer a quiz. Anyone who may view a quiz may submit a result for
   * it, so this is the same rule `QuizService` uses to show the quiz's form.
   *
   * @param userId The id of the user submitting answers
   * @param quiz The quiz they are answering
   * @returns `true` if the quiz is public, `userId` owns it, or `userId` is an allowed user
   */
  private canUserViewQuiz(userId: string, quiz: Quiz): boolean {
    return (
      quiz.isPublic ||
      quiz.user === userId ||
      quiz.allowedUsers.includes(userId)
    )
  }
}
