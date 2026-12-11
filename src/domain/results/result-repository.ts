import Result from 'domain/results/result'
import { IdType } from 'domain/common/entity-id'
import Saved from 'domain/common/saved'
import IRepository from 'domain/common/repository'
import { Page, PageOptions } from 'domain/common/paging'

/**
 * Abstraction layer for result data access.
 */
export interface IResultRepository extends IRepository<Result> {
  /**
   * Finds a quiz result by the user id and quiz id
   * @param userId Id of user that has the result
   * @param quizId Id of quiz that the result is for
   */
  findByUserAndQuizId(
    userId: IdType,
    quizId: IdType
  ): Promise<Saved<Result> | null>

  /**
   * Gets the count of all quiz results with the given quiz id
   * @param quizId Id of quiz to count results for
   * @returns Count of results for the quiz
   */
  getResultCountForQuiz(quizId: IdType): Promise<number>

  /**
   * Finds all quiz results with the given quiz id
   * @param quizId Id of quiz that the result is for
   */
  findAllByQuizId(quizId: IdType): Promise<Saved<Result>[]>

  /**
   * Gets the ids of all quiz results with the given quiz id, oldest first.
   * @param quizId Id of quiz that the results are for
   */
  findIdsByQuizId(quizId: IdType): Promise<IdType[]>

  /**
   * Gets all quiz results for the user with `id` equal to `user`, oldest first.
   *
   * @param user id of the user to search by - results with a `user` field
   * equal to this value will be returned.
   */
  findByUserId(user: IdType): Promise<Saved<Result>[]>

  /**
   * Gets the ids of all quiz results for the user with `id` equal to `user`,
   * oldest first.
   *
   * @param user id of the user to search by
   */
  findIdsByUserId(user: IdType): Promise<IdType[]>

  /**
   * Gets one page of quiz results with the given quiz id, newest first.
   * @param quizId Id of quiz that the results are for
   * @param opts page number and size
   */
  findPageByQuizId(
    quizId: IdType,
    opts?: PageOptions
  ): Promise<Page<Saved<Result>>>

  /**
   * Gets one page of quiz results for the user with `id` equal to `user`,
   * newest first.
   *
   * @param user id of the user to search by - results with a `user` field
   * equal to this value will be returned.
   * @param opts page number and size
   */
  findPageByUserId(
    user: IdType,
    opts?: PageOptions
  ): Promise<Page<Saved<Result>>>

  /**
   * Deletes all quiz results for the user with `id` equal to `user`.
   *
   * @param user id of the user to search by - results with a `user` field
   * equal to this value will be deleted.
   *
   * @returns Count deleted.
   */
  deleteByUserId(user: IdType): Promise<number>

  /**
   * Deletes all quiz results for the quiz with `id` equal to `quiz`.
   *
   * @param quiz id of the quiz to search by - results with a `quiz` field
   * equal to this value will be deleted.
   *
   * @returns Count deleted.
   */
  deleteByQuizId(quiz: IdType): Promise<number>

  /**
   * Deletes quiz results by their `quiz` value.
   *
   * @param quizIds IDs of the quizzes to search by - results with a `quiz` field
   * equal to any of these values will be deleted.
   *
   * @returns Count deleted.
   */
  deleteIfQuizIdIn(quizIds: IdType[]): Promise<number>
}
