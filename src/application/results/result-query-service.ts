import { IdType } from 'domain/common/entity-id'
import { Page, PageOptions } from 'application/common/paging'
import {
  ResultListingResponse,
  ResultResponse,
} from 'application/results/dto/result'

/**
 * Reads quiz results as responses, with the usernames and quiz title they show
 * looked up. None of these check permissions: callers must check the request
 * user may see the results.
 *
 * Every method throws `ServiceInvariantError` if a result references a user or
 * quiz that doesn't exist.
 */
export interface IResultQueryService {
  /**
   * Finds a user's result for a quiz, as a listing. Its score is left out
   * unless the quiz publishes its results or `viewerId` owns the quiz.
   * @returns The listing, or `null` if the user has no result for the quiz
   */
  findListingByUserAndQuiz(
    userId: IdType,
    quizId: IdType,
    viewerId: IdType
  ): Promise<ResultListingResponse | null>

  /**
   * Finds a user's result for a quiz, in full format. Its score and answers
   * are left out unless the quiz publishes its results or `viewerId` owns the
   * quiz.
   * @returns The result, or `null` if the user has no result for the quiz
   */
  findFullByUserAndQuiz(
    userId: IdType,
    quizId: IdType,
    viewerId: IdType
  ): Promise<ResultResponse | null>

  /**
   * Gets one page of a user's results, as listings, newest first. Scores are
   * left out for quizzes that don't publish their results.
   */
  findListingPageByUser(
    userId: IdType,
    opts?: PageOptions
  ): Promise<Page<ResultListingResponse>>

  /**
   * Gets one page of a user's results, in full format, newest first. Scores
   * and answers are left out for quizzes that don't publish their results.
   */
  findFullPageByUser(
    userId: IdType,
    opts?: PageOptions
  ): Promise<Page<ResultResponse>>

  /**
   * Gets one page of a user's results for quizzes `quizOwnerId` owns, as
   * listings, newest first. Nothing is left out, even for quizzes that don't
   * publish their results: callers must check the request user is
   * `quizOwnerId`.
   */
  findListingPageByUserAndQuizOwner(
    userId: IdType,
    quizOwnerId: IdType,
    opts?: PageOptions
  ): Promise<Page<ResultListingResponse>>

  /**
   * Gets one page of a user's results for quizzes `quizOwnerId` owns, in full
   * format, newest first. Nothing is left out, even for quizzes that don't
   * publish their results: callers must check the request user is
   * `quizOwnerId`.
   */
  findFullPageByUserAndQuizOwner(
    userId: IdType,
    quizOwnerId: IdType,
    opts?: PageOptions
  ): Promise<Page<ResultResponse>>

  /**
   * Gets all of a user's results, as listings, oldest first. Scores are left
   * out for quizzes that don't publish their results.
   */
  findListingsByUser(userId: IdType): Promise<ResultListingResponse[]>

  /**
   * Gets all of a user's results, in full format, oldest first. Scores and
   * answers are left out for quizzes that don't publish their results.
   */
  findFullByUser(userId: IdType): Promise<ResultResponse[]>

  /**
   * Gets one page of the results for a quiz, as listings, newest first.
   * Nothing is left out: callers must check the request user owns the quiz.
   */
  findListingPageByQuiz(
    quizId: IdType,
    opts?: PageOptions
  ): Promise<Page<ResultListingResponse>>

  /**
   * Gets one page of the results for a quiz, in full format, newest first.
   * Nothing is left out: callers must check the request user owns the quiz.
   */
  findFullPageByQuiz(
    quizId: IdType,
    opts?: PageOptions
  ): Promise<Page<ResultResponse>>

  /**
   * Gets all results for a quiz, as listings, oldest first. Nothing is left
   * out: callers must check the request user owns the quiz.
   */
  findListingsByQuiz(quizId: IdType): Promise<ResultListingResponse[]>

  /**
   * Gets all results for a quiz, in full format, oldest first. Nothing is left
   * out: callers must check the request user owns the quiz.
   */
  findFullByQuiz(quizId: IdType): Promise<ResultResponse[]>
}
