import { Collection, Filter, ObjectId, WithId } from 'mongodb'
import { Service } from 'express-di'
import DbService from 'services/db'
import Quiz from 'models/quiz'
import Repository from './repository'
import { toObjectId } from './objectid'
import { findPage, Page, PageOptions } from './paging'

/**
 * Abstraction layer for quiz data access.
 */
export abstract class IQuizRepository {
  abstract findById(id: string | ObjectId): Promise<WithId<Quiz> | null>

  abstract insert(quiz: Quiz): Promise<ObjectId>

  abstract update(id: string | ObjectId, quiz: Partial<Quiz>): Promise<void>

  abstract delete(id: string | ObjectId): Promise<void>

  /**
   * Gets all quizzes created by the user with `_id` equal to `user`.
   *
   * @param user id of the user to search by - quizzes with a `user` field
   * equal to this value will be returned.
   */
  abstract findByUserId(user: string | ObjectId): Promise<WithId<Quiz>[]>

  /**
   * Gets one page of quizzes created by the user with `_id` equal to `user`,
   * newest first.
   *
   * @param user id of the user to search by - quizzes with a `user` field
   * equal to this value will be returned.
   * @param opts page number and size
   */
  abstract findPageByUserId(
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
  abstract deleteByUserId(user: string | ObjectId): Promise<number>
}

@Service()
export default class QuizRepository extends IQuizRepository {
  private _repoBase!: Repository<Quiz>
  private collection!: Collection<Quiz>

  constructor(private db: DbService) {
    super()
  }

  onInit() {
    this._repoBase = new Repository<Quiz>(this.db.quizzes)
    this.collection = this.db.quizzes
  }

  async findById(id: string | ObjectId): Promise<WithId<Quiz> | null> {
    return this._repoBase.findById(id)
  }

  async insert(quiz: Quiz): Promise<ObjectId> {
    return this._repoBase.insert(quiz)
  }

  async update(id: string | ObjectId, quiz: Partial<Quiz>): Promise<void> {
    await this._repoBase.update(id, quiz)
  }

  async delete(id: string | ObjectId): Promise<void> {
    await this._repoBase.delete(id)
  }

  async findByUserId(user: string | ObjectId): Promise<WithId<Quiz>[]> {
    const userId = toObjectId(user)
    return this.collection.find({ user: userId }).toArray()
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
