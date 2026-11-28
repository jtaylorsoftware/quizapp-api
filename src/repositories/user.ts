import { Collection, ObjectId, WithId } from 'mongodb'
import User from 'models/user'
import Repository, { IRepository } from './repository'
import { toObjectId, toObjectIds } from './objectid'

/**
 * Abstraction layer for user data access.
 */
export interface IUserRepository extends Omit<IRepository<User>, 'update'> {
  /**
   * Returns an array of usernames with the given ids
   * @param ids
   * @returns Usernames corresponding to the given ids
   */
  getUsernames(ids: Array<string | ObjectId>): Promise<string[]>

  /**
   * Returns an array of ids from usernames
   * @param usernames
   * @returns ids of users with related usernames
   */
  getUserIds(usernames: string[]): Promise<ObjectId[]>

  /**
   * Finds a single user by email
   * @param email
   * @returns User entity without sensitive information
   */
  findByEmail(email: string): Promise<WithId<User> | null>

  /**
   * Finds a single user by username
   * @param username
   * @returns User entity without sensitive information
   */
  findByUsername(username: string): Promise<WithId<User> | null>

  /**
   * Updates a user's email
   * @param user User or User ID to update
   * @param email Email to replace current
   */
  updateEmail(user: string | ObjectId, email: string): Promise<void>

  /**
   * Updates a user's password
   * @param user User or User ID to update
   * @param password password to replace current
   */
  updatePassword(user: string | ObjectId, password: string): Promise<void>
}

export default class UserRepository
  extends Repository<User>
  implements IUserRepository
{
  constructor(collection: Collection<User>) {
    super(collection)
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
