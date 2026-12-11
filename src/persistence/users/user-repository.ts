import { Collection } from 'mongodb'
import User from 'domain/users/user'
import UserModel from './user-model'
import { IdType } from 'domain/common/entity-id'
import Saved from 'domain/common/saved'
import Repository, { IRepository } from 'repositories/repository'
import UserMapper from './user-mapper'
import { toObjectIds } from 'persistence/common/objectid'

/**
 * Abstraction layer for user data access.
 */
export interface IUserRepository extends IRepository<User> {
  /**
   * Returns an array of usernames with the given ids
   * @param ids
   * @returns Usernames corresponding to the given ids
   */
  getUsernames(ids: readonly IdType[]): Promise<string[]>

  /**
   * Returns an array of ids from usernames
   * @param usernames
   * @returns ids of users with related usernames
   */
  getUserIds(usernames: string[]): Promise<IdType[]>

  /**
   * Finds a single user by email
   * @param email
   * @returns The user, or `null` if there is none
   */
  findByEmail(email: string): Promise<Saved<User> | null>

  /**
   * Finds a single user by username
   * @param username
   * @returns The user, or `null` if there is none
   */
  findByUsername(username: string): Promise<Saved<User> | null>

  /**
   * Updates a user's email
   * @param user User ID to update
   * @param email Email to replace current
   */
  updateEmail(user: IdType, email: string): Promise<void>

  /**
   * Updates a user's password
   * @param user User ID to update
   * @param password password to replace current
   */
  updatePassword(user: IdType, password: string): Promise<void>
}

export default class UserRepository
  extends Repository<User, UserModel>
  implements IUserRepository
{
  constructor(collection: Collection<UserModel>) {
    super(collection, new UserMapper())
  }

  async getUsernames(ids: readonly IdType[]): Promise<string[]> {
    const objectIds = toObjectIds(ids)
    return await this.collection
      .find({ _id: { $in: objectIds } })
      .map((user) => user.username)
      .toArray()
  }

  async getUserIds(usernames: string[]): Promise<IdType[]> {
    return await this.collection
      .find({ username: { $in: usernames } })
      .map((user) => user._id.toHexString())
      .toArray()
  }

  async findByEmail(email: string): Promise<Saved<User> | null> {
    const doc = await this.collection.findOne({ email })
    return doc == null ? null : this.mapper.fromEntity(doc)
  }

  async findByUsername(username: string): Promise<Saved<User> | null> {
    const doc = await this.collection.findOne({ username })
    return doc == null ? null : this.mapper.fromEntity(doc)
  }

  async updateEmail(user: IdType, email: string): Promise<void> {
    await this.update(user, { email })
  }

  async updatePassword(user: IdType, password: string): Promise<void> {
    await this.update(user, { password })
  }
}
