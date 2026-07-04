import { Collection, Filter, ObjectId, WithId } from 'mongodb'
import { Service } from 'express-di'
import DbService from 'services/db'
import Quiz from 'models/quiz'
import Repository from './repository'

/**
 * Abstraction layer for quiz data access.
 */
export abstract class IQuizRepository {
  abstract findById(id: string | ObjectId): Promise<WithId<Quiz> | null>

  abstract insert(quiz: Quiz): Promise<ObjectId>

  abstract update(id: string | ObjectId, quiz: Partial<Quiz>): Promise<void>

  abstract delete(id: string | ObjectId): Promise<void>

  /**
   * Adds a quiz result to a quiz
   * @param quiz quiz id
   * @param result
   */
  abstract addResult(
    quiz: string | ObjectId,
    result: string | ObjectId
  ): Promise<void>

  /**
   * Gets all quizzes created by the user with `_id` equal to `user`.
   *
   * @param user id of the user to search by - quizzes with a `user` field
   * equal to this value will be returned.
   */
  abstract findByUserId(user: string | ObjectId): Promise<WithId<Quiz>[]>

  /**
   * Deletes all quizzes created by the user with `_id` equal to `user`.
   *
   * @param user id of the user to search by - quizzes with a `user` field
   * equal to this value will be deleted.
   *
   * @returns Count deleted.
   */
  abstract deleteByUserId(user: string | ObjectId): Promise<number>

  /**
   * Removes a result from the quiz's list of results
   * @param quiz quiz id
   * @param result
   */
  abstract removeResult(
    quiz: string | ObjectId,
    result: string | ObjectId
  ): Promise<void>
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

  async addResult(
    quiz: string | ObjectId,
    result: string | ObjectId
  ): Promise<void> {
    if (!ObjectId.isValid(quiz) || !ObjectId.isValid(result)) {
      // TODO throw
      return
    }
    const _id: ObjectId = new ObjectId(quiz)
    const resultId: ObjectId = new ObjectId(result)
    await this.collection.updateOne(
      { _id },
      {
        $addToSet: {
          results: resultId,
        },
      }
    )
  }

  async findByUserId(user: string | ObjectId): Promise<WithId<Quiz>[]> {
    if (!ObjectId.isValid(user)) {
      // TODO throw
      return []
    }

    // TODO paging
    return this.collection
      .find({ user: new ObjectId(user) } as Filter<Quiz>)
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
      } as Filter<Quiz>)
    ).deletedCount
  }

  async removeResult(
    quiz: string | ObjectId,
    result: string | ObjectId
  ): Promise<void> {
    if (!ObjectId.isValid(quiz) || !ObjectId.isValid(result)) {
      // TODO throw
      return
    }
    const _id: ObjectId = new ObjectId(quiz)
    const resultId: ObjectId = new ObjectId(result)
    await this.collection.updateOne(
      { _id },
      {
        $pull: {
          results: resultId,
        },
      }
    )
  }
}
