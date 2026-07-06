import { Collection, ObjectId, WithId } from 'mongodb'
import { Service } from 'express-di'
import DbService from 'services/db'
import User from 'models/user'
import Repository from './repository'
import { toObjectId, toObjectIds } from './objectid'

/**
 * Abstraction layer for user data access.
 */
export abstract class IUserRepository {
  abstract findById(id: string | ObjectId): Promise<WithId<User> | null>

  abstract insert(user: User): Promise<ObjectId>

  abstract delete(id: string | ObjectId): Promise<void>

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

  async getUsernames(ids: Array<string | ObjectId>): Promise<string[]> {
    const objectIds = toObjectIds(ids)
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
    const _id = toObjectId(user)
    await this.collection.findOneAndUpdate({ _id }, { $set: { email } })
  }

  async updatePassword(
    user: string | ObjectId,
    password: string
  ): Promise<void> {
    const _id = toObjectId(user)
    await this.collection.findOneAndUpdate({ _id }, { $set: { password } })
  }
}
