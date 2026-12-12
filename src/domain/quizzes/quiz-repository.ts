import Quiz from 'domain/quizzes/quiz'
import { IdType } from 'domain/common/entity-id'
import Saved from 'domain/common/saved'
import IRepository from 'domain/common/repository'

/**
 * Stores quizzes for domain operations.
 */
export interface IQuizRepository extends IRepository<Quiz> {
  /**
   * Gets all quizzes created by the user with `id` equal to `user`.
   *
   * @param user id of the user to search by - quizzes with a `user` field
   * equal to this value will be returned.
   */
  findByUserId(user: IdType): Promise<Saved<Quiz>[]>

  /**
   * Gets the ids of all quizzes created by the user with `id` equal to `user`,
   * oldest first.
   *
   * @param user id of the user to search by
   */
  findIdsByUserId(user: IdType): Promise<IdType[]>

  /**
   * Deletes all quizzes created by the user with `id` equal to `user`.
   *
   * @param user id of the user to search by - quizzes with a `user` field
   * equal to this value will be deleted.
   *
   * @returns Count deleted.
   */
  deleteByUserId(user: IdType): Promise<number>

  /**
   * Replaces the given fields of one, except its `id` and `date`.
   * @param data values to replace current values with
   */
  update(id: IdType, data: Partial<Quiz>): Promise<void>
}
