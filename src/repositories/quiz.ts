import { Collection, ObjectId, WithId } from 'mongodb'
import Quiz from 'models/quiz'
import Repository, { IRepository } from './repository'
import { toObjectId } from './objectid'
import { findPage, Page, PageOptions } from './paging'

/**
 * Abstraction layer for quiz data access.
 */
export interface IQuizRepository extends IRepository<Quiz> {
  /**
   * Gets all quizzes created by the user with `_id` equal to `user`.
   *
   * @param user id of the user to search by - quizzes with a `user` field
   * equal to this value will be returned.
   */
  findByUserId(user: string | ObjectId): Promise<WithId<Quiz>[]>

  /**
   * Gets the ids of all quizzes created by the user with `_id` equal to `user`,
   * oldest first.
   *
   * @param user id of the user to search by
   */
  findIdsByUserId(user: string | ObjectId): Promise<ObjectId[]>

  /**
   * Gets one page of quizzes created by the user with `_id` equal to `user`,
   * newest first.
   *
   * @param user id of the user to search by - quizzes with a `user` field
   * equal to this value will be returned.
   * @param opts page number and size
   */
  findPageByUserId(
    user: string | ObjectId,
    opts?: PageOptions
  ): Promise<Page<WithId<Quiz>>>

  /**
   * Deletes all quizzes created by the user with `_id` equal to `user`.
   *
   * @param user id of the user to search by - quizzes with a `user` field
   * equal to this value will be deleted.
   *
   * @returns Count deleted.
   */
  deleteByUserId(user: string | ObjectId): Promise<number>
}

export default class QuizRepository
  extends Repository<Quiz>
  implements IQuizRepository
{
  constructor(collection: Collection<Quiz>) {
    super(collection)
  }

  async findByUserId(user: string | ObjectId): Promise<WithId<Quiz>[]> {
    const userId = toObjectId(user)
    return this.collection.find({ user: userId }).toArray()
  }

  async findIdsByUserId(user: string | ObjectId): Promise<ObjectId[]> {
    const userId = toObjectId(user)
    return this.collection
      .find({ user: userId }, { projection: { _id: 1 } })
      .sort({ _id: 1 })
      .map((quiz) => quiz._id)
      .toArray()
  }

  async findPageByUserId(
    user: string | ObjectId,
    opts?: PageOptions
  ): Promise<Page<WithId<Quiz>>> {
    const userId = toObjectId(user)
    return findPage(this.collection, { user: userId }, opts)
  }

  async deleteByUserId(user: string | ObjectId): Promise<number> {
    const userId = toObjectId(user)

    return (
      await this.collection.deleteMany({
        user: userId,
      })
    ).deletedCount
  }
}
