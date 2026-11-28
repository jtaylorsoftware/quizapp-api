import { Collection, Filter, ObjectId, WithId } from 'mongodb'
import { Service } from 'express-di'
import DbService from 'services/db'
import Result from 'models/result'
import Repository from './repository'
import { toObjectId, toObjectIds } from './objectid'
import { findPage, Page, PageOptions } from './paging'

/**
 * Abstraction layer for result data access.
 */
export abstract class IResultRepository {
  abstract findById(id: string | ObjectId): Promise<WithId<Result> | null>

  abstract insert(result: Result): Promise<ObjectId>

  abstract delete(id: string | ObjectId): Promise<void>

  /**
   * Finds a quiz result by the user id and quiz id
   * @param userId Id of user that has the result
   * @param quizId Id of quiz that the result is for
   */
  abstract findByUserAndQuizId(
    userId: string | ObjectId,
    quizId: string | ObjectId
  ): Promise<WithId<Result> | null>

  /**
   * Gets the count of all quiz results with the given quiz id
   * @param quizId Id of quiz to count results for
   * @returns Count of results for the quiz
   */
  abstract getResultCountForQuiz(quizId: string | ObjectId): Promise<number>

  /**
   * Finds all quiz results with the given quiz id
   * @param quizId Id of quiz that the result is for
   */
  abstract findAllByQuizId(quizId: string | ObjectId): Promise<WithId<Result>[]>

  /**
   * Gets one page of quiz results with the given quiz id, newest first.
   * @param quizId Id of quiz that the results are for
   * @param opts page number and size
   */
  abstract findPageByQuizId(
    quizId: string | ObjectId,
    opts?: PageOptions
  ): Promise<Page<WithId<Result>>>

  /**
   * Gets one page of quiz results for the user with `_id` equal to `user`,
   * newest first.
   *
   * @param user id of the user to search by - results with a `user` field
   * equal to this value will be returned.
   * @param opts page number and size
   */
  abstract findPageByUserId(
    user: string | ObjectId,
    opts?: PageOptions
  ): Promise<Page<WithId<Result>>>

  /**
   * Deletes all quiz results for the user with `_id` equal to `user`.
   *
   * @param user id of the user to search by - results with a `user` field
   * equal to this value will be deleted.
   *
   * @returns Count deleted.
   */
  abstract deleteByUserId(user: string | ObjectId): Promise<number>

  /**
   * Deletes all quiz results for the quiz with `_id` equal to `quiz`.
   *
   * @param quiz id of the quiz to search by - results with a `quiz` field
   * equal to this value will be deleted.
   *
   * @returns Count deleted.
   */
  abstract deleteByQuizId(quiz: string | ObjectId): Promise<number>

  /**
   * Deletes quiz results by their `quiz` value.
   *
   * @param quizIds IDs of the quizzes to search by - results with a `quiz` field
   * equal to any of these values will be deleted.
   *
   * @returns Count deleted.
   */
  abstract deleteIfQuizIdIn(quizIds: string[] | ObjectId[]): Promise<number>
}

@Service()
export default class ResultRepository extends IResultRepository {
  private _repoBase!: Repository<Result>
  private collection!: Collection<Result>

  constructor(private db: DbService) {
    super()
  }

  onInit() {
    this._repoBase = new Repository<Result>(this.db.results)
    this.collection = this.db.results
  }

  async findById(id: string | ObjectId): Promise<WithId<Result> | null> {
    return this._repoBase.findById(id)
  }

  async insert(result: Result): Promise<ObjectId> {
    return this._repoBase.insert(result)
  }

  async delete(id: string | ObjectId): Promise<void> {
    await this._repoBase.delete(id)
  }

  async findByUserAndQuizId(
    userId: string | ObjectId,
    quizId: string | ObjectId
  ): Promise<WithId<Result> | null> {
    const resolvedUserId = toObjectId(userId)
    const resolvedQuizId = toObjectId(quizId)
    return await this.collection.findOne({
      user: resolvedUserId,
      quiz: resolvedQuizId,
    })
  }

  async getResultCountForQuiz(quizId: string | ObjectId): Promise<number> {
    const resolvedQuizId = toObjectId(quizId)
    return await this.collection.countDocuments({
      quiz: resolvedQuizId,
    })
  }

  async findAllByQuizId(quizId: string | ObjectId): Promise<WithId<Result>[]> {
    const resolvedQuizId = toObjectId(quizId)
    return await this.collection
      .find({
        quiz: resolvedQuizId,
      })
      .toArray()
  }

  async findPageByQuizId(
    quizId: string | ObjectId,
    opts?: PageOptions
  ): Promise<Page<WithId<Result>>> {
    const resolvedQuizId = toObjectId(quizId)
    return findPage(this.collection, { quiz: resolvedQuizId }, opts)
  }

  async findPageByUserId(
    user: string | ObjectId,
    opts?: PageOptions
  ): Promise<Page<WithId<Result>>> {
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

  async deleteByQuizId(quiz: string | ObjectId): Promise<number> {
    const quizId = toObjectId(quiz)

    return (
      await this.collection.deleteMany({
        quiz: quizId,
      })
    ).deletedCount
  }

  async deleteIfQuizIdIn(quizIds: string[] | ObjectId[]): Promise<number> {
    const ids = toObjectIds(quizIds)

    return (
      await this.collection.deleteMany({
        quiz: { $in: ids },
      })
    ).deletedCount
  }
}
