import { Collection } from 'mongodb'
import Quiz from 'domain/quizzes/quiz'
import QuizModel from './quiz-model'
import { IdType } from 'domain/common/entity-id'
import Saved from 'domain/common/saved'
import Repository, { IRepository } from 'repositories/repository'
import QuizMapper from './quiz-mapper'
import { toObjectId } from 'persistence/common/objectid'
import { Page, PageOptions } from 'application/common/paging'

/**
 * Abstraction layer for quiz data access.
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
   * Gets one page of quizzes created by the user with `id` equal to `user`,
   * newest first.
   *
   * @param user id of the user to search by - quizzes with a `user` field
   * equal to this value will be returned.
   * @param opts page number and size
   */
  findPageByUserId(user: IdType, opts?: PageOptions): Promise<Page<Saved<Quiz>>>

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

export default class QuizRepository
  extends Repository<Quiz, QuizModel>
  implements IQuizRepository
{
  constructor(collection: Collection<QuizModel>) {
    super(collection, new QuizMapper())
  }

  async findByUserId(user: IdType): Promise<Saved<Quiz>[]> {
    const userId = toObjectId(user)
    return this.collection
      .find({ user: userId })
      .map((doc) => this.mapper.fromEntity(doc))
      .toArray()
  }

  async findIdsByUserId(user: IdType): Promise<IdType[]> {
    const userId = toObjectId(user)
    return this.collection
      .find({ user: userId }, { projection: { _id: 1 } })
      .sort({ _id: 1 })
      .map((quiz) => quiz._id.toHexString())
      .toArray()
  }

  async findPageByUserId(
    user: IdType,
    opts?: PageOptions
  ): Promise<Page<Saved<Quiz>>> {
    const userId = toObjectId(user)
    return this.findConvertedPage({ user: userId }, opts)
  }

  async deleteByUserId(user: IdType): Promise<number> {
    const userId = toObjectId(user)

    return (
      await this.collection.deleteMany({
        user: userId,
      })
    ).deletedCount
  }
}
