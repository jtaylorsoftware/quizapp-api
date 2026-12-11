import User from 'domain/users/user'
import { IdType } from 'domain/common/entity-id'
import Saved from 'domain/common/saved'
import IRepository from 'domain/common/repository'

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
