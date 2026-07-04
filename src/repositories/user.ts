import { Collection, ObjectId, WithId } from 'mongodb'
import { Service } from 'express-di'
import DbService from 'services/db'
import User from 'models/user'
import Repository from './repository'

/**
 * Abstraction layer for user data access.
 */
export abstract class IUserRepository {
  abstract findById(id: string | ObjectId): Promise<WithId<User> | null>

  abstract insert(user: User): Promise<ObjectId>

  abstract delete(id: string | ObjectId): Promise<void>

  /**
   * Updates a user's quizzes
   * @param user User or ID of User to modify
   * @param quiz Quiz or ID a Quiz to add
   */
  abstract addQuiz(
    user: string | ObjectId,
    quiz: string | ObjectId
  ): Promise<void>

  /**
   * Updates a user's quiz results
   * @param user User or ID of User to modify
   * @param result quiz result or ID of quiz result
   */
  abstract addResult(
    user: string | ObjectId,
    result: string | ObjectId
  ): Promise<void>

  /**
   * Remove a quiz from User's quizzes
   * @param user User or ID of User to modify
   * @param quiz Quiz or ID a Quiz to remove
   */
  abstract removeQuiz(
    user: string | ObjectId,
    quiz: string | ObjectId
  ): Promise<void>

  /**
   * Remove a user's quiz result
   * @param user User or ID of User to modify
   * @param result Result or ID a Result to remove
   */
  abstract removeResult(
    user: string | ObjectId,
    result: string | ObjectId
  ): Promise<void>

  /**
   * Returns an array of usernames with the given ids
   * @param ids
   * @returns Usernames corresponding to the given ids
   */
  abstract getUsernames(ids: Array<string | ObjectId>): Promise<string[]>

  /**
   * Returns an array of ids from usernames
   * @param usernames
   * @returns ids of users with related usernames
   */
  abstract getUserIds(usernames: string[]): Promise<ObjectId[]>

  /**
   * Finds a single user by email
   * @param email
   * @returns User entity without sensitive information
   */
  abstract findByEmail(email: string): Promise<WithId<User> | null>

  /**
   * Finds a single user by username
   * @param username
   * @returns User entity without sensitive information
   */
  abstract findByUsername(username: string): Promise<WithId<User> | null>

  /**
   * Updates a user's email
   * @param user User or User ID to update
   * @param email Email to replace current
   */
  abstract updateEmail(user: string | ObjectId, email: string): Promise<void>

  /**
   * Updates a user's password
   * @param user User or User ID to update
   * @param password password to replace current
   */
  abstract updatePassword(
    user: string | ObjectId,
    password: string
  ): Promise<void>
}

@Service()
export default class UserRepository extends IUserRepository {
  private _repoBase!: Repository<User>
  private collection!: Collection<User>

  constructor(private db: DbService) {
    super()
  }

  onInit() {
    this._repoBase = new Repository<User>(this.db.users)
    this.collection = this.db.users
  }

  async findById(id: string | ObjectId): Promise<WithId<User> | null> {
    return this._repoBase.findById(id)
  }

  async insert(user: User): Promise<ObjectId> {
    return this._repoBase.insert(user)
  }

  async delete(id: string | ObjectId): Promise<void> {
    await this._repoBase.delete(id)
  }

  async addQuiz(
    user: string | ObjectId,
    quiz: string | ObjectId
  ): Promise<void> {
    if (!ObjectId.isValid(user) || !ObjectId.isValid(quiz)) {
      return
    }
    const _id: ObjectId = new ObjectId(user)
    const quizId: ObjectId = new ObjectId(quiz)
    await this.collection.updateOne(
      { _id },
      {
        $addToSet: {
          quizzes: quizId,
        },
      }
    )
  }

  async addResult(
    user: string | ObjectId,
    result: string | ObjectId
  ): Promise<void> {
    if (!ObjectId.isValid(user) || !ObjectId.isValid(result)) {
      // TODO throw
      return
    }
    const _id: ObjectId = new ObjectId(user)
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

  async removeQuiz(
    user: string | ObjectId,
    quiz: string | ObjectId
  ): Promise<void> {
    if (!ObjectId.isValid(user) || !ObjectId.isValid(quiz)) {
      // TODO throw
      return
    }
    const _id: ObjectId = new ObjectId(user)
    const quizId: ObjectId = new ObjectId(quiz)
    await this.collection.updateOne(
      { _id },
      {
        $pull: {
          quizzes: quizId,
        },
      }
    )
  }

  async removeResult(
    user: string | ObjectId,
    result: string | ObjectId
  ): Promise<void> {
    if (!ObjectId.isValid(user) || !ObjectId.isValid(result)) {
      // TODO throw
      return
    }
    const _id: ObjectId = new ObjectId(user)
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

  async getUsernames(ids: Array<string | ObjectId>): Promise<string[]> {
    const objectIds = ids
      .filter((id) => ObjectId.isValid(id))
      .map((id) => new ObjectId(id))
    return await this.collection
      .find({ _id: { $in: objectIds } })
      .map((user) => user.username)
      .toArray()
  }

  async getUserIds(usernames: string[]): Promise<ObjectId[]> {
    return await this.collection
      .find({ username: { $in: usernames } })
      .map((user) => user._id)
      .toArray()
  }

  async findByEmail(email: string): Promise<WithId<User> | null> {
    return await this.collection.findOne({ email })
  }

  async findByUsername(username: string): Promise<WithId<User> | null> {
    return await this.collection.findOne({ username })
  }

  async updateEmail(user: string | ObjectId, email: string): Promise<void> {
    if (!ObjectId.isValid(user)) {
      // TODO throw
      return
    }
    const _id: ObjectId = new ObjectId(user)
    await this.collection.findOneAndUpdate({ _id }, { $set: { email } })
  }

  async updatePassword(
    user: string | ObjectId,
    password: string
  ): Promise<void> {
    if (!ObjectId.isValid(user)) {
      // TODO throw
      return
    }
    const _id: ObjectId = new ObjectId(user)
    await this.collection.findOneAndUpdate({ _id }, { $set: { password } })
  }
}
