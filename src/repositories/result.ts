import { Collection, Filter, ObjectId, WithId } from 'mongodb'
import { Service } from 'express-di'
import DbService from 'services/db'
import Result from 'models/result'
import Repository from './repository'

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
  ): Promise<Result | null>

  /**
   * Finds all quiz results with the given quiz id
   * @param quizId Id of quiz that the result is for
   */
  abstract findAllByQuizId(quizId: string | ObjectId): Promise<Result[]>

  /**
   * Gets all quiz results for the user with `_id` equal to `user`.
   *
   * @param user id of the user to search by - results with a `user` field
   * equal to this value will be returned.
   */
  abstract findByUserId(user: string | ObjectId): Promise<WithId<Result>[]>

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
  ): Promise<Result | null> {
    if (!ObjectId.isValid(userId) || !ObjectId.isValid(quizId)) {
      // TODO throw
      return null
    }
    return await this.collection.findOne({
      user: new ObjectId(userId),
      quiz: new ObjectId(quizId),
    })
  }

  async findAllByQuizId(quizId: string | ObjectId): Promise<Result[]> {
    if (!ObjectId.isValid(quizId)) {
      // TODO throw
      return []
    }
    return await this.collection
      .find({
        quiz: new ObjectId(quizId),
      })
      .toArray()
  }

  async findByUserId(user: string | ObjectId): Promise<WithId<Result>[]> {
    if (!ObjectId.isValid(user)) {
      // TODO throw
      return []
    }

    // TODO paging
    return this.collection
      .find({ user: new ObjectId(user) } as Filter<Result>)
      .toArray()
  }

  async deleteByUserId(user: string | ObjectId): Promise<number> {
    if (!ObjectId.isValid(user)) {
      // TODO throw
      return 0
    }

    return (
      await this.collection.deleteMany({
        user: new ObjectId(user),
      } as Filter<Result>)
    ).deletedCount
  }

  async deleteByQuizId(quiz: string | ObjectId): Promise<number> {
    if (!ObjectId.isValid(quiz)) {
      // TODO throw
      return 0
    }

    return (
      await this.collection.deleteMany({
        quiz: new ObjectId(quiz),
      } as Filter<Result>)
    ).deletedCount
  }

  async deleteIfQuizIdIn(quizIds: string[] | ObjectId[]): Promise<number> {
    if (quizIds.some((id) => !ObjectId.isValid(id))) {
      // TODO throw
      return 0
    }

    const ids = quizIds.map((id) => new ObjectId(id))

    return (
      await this.collection.deleteMany({
        quiz: { $in: ids },
      } as Filter<Result>)
    ).deletedCount
  }
}
