import { IdType } from 'domain/common/entity-id'
import { Page, PageOptions } from 'application/common/paging'
import {
  QuizFormResponse,
  QuizListingResponse,
  QuizResponse,
} from 'application/quizzes/dto/quiz'

/**
 * Reads quizzes as responses, with the data they need from other collections
 * looked up. None of these check permissions: callers must check the request
 * user may see the quiz.
 */
export interface IQuizQueryService {
  /**
   * Finds a quiz as a listing.
   * @returns The listing, or `null` if there is no quiz with the id
   */
  findListingById(quizId: IdType): Promise<QuizListingResponse | null>

  /**
   * Finds a quiz in full format, with its allowed users as usernames.
   * @returns The quiz, or `null` if there is no quiz with the id
   */
  findFullById(quizId: IdType): Promise<QuizResponse | null>

  /**
   * Finds a quiz as a form to answer, with its owner as a username.
   *
   * @throws ServiceInvariantError If the quiz owner doesn't exist.
   * @returns The form, or `null` if there is no quiz with the id
   */
  findFormById(quizId: IdType): Promise<QuizFormResponse | null>

  /**
   * Gets one page of the quizzes `userId` created, as listings, newest first.
   */
  findListingPageByUser(
    userId: IdType,
    opts?: PageOptions
  ): Promise<Page<QuizListingResponse>>

  /**
   * Gets one page of the quizzes `userId` created, in full format, newest first.
   */
  findFullPageByUser(
    userId: IdType,
    opts?: PageOptions
  ): Promise<Page<QuizResponse>>

  /**
   * Gets all quizzes `userId` created, as listings, oldest first.
   */
  findListingsByUser(userId: IdType): Promise<QuizListingResponse[]>

  /**
   * Gets all quizzes `userId` created, in full format, oldest first.
   */
  findFullByUser(userId: IdType): Promise<QuizResponse[]>

  /**
   * Gets the ids of all results submitted for a quiz, oldest first.
   */
  findResultIds(quizId: IdType): Promise<IdType[]>
}
