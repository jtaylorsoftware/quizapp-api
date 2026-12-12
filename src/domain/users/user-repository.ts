import User from 'domain/users/user'
import { IdType } from 'domain/common/entity-id'
import Saved from 'domain/common/saved'
import IRepository from 'domain/common/repository'

/**
 * Stores users for domain operations.
 */
export interface IUserRepository extends IRepository<User> {
  /**
   * Finds the users with the given ids. Ids with no user are skipped.
   */
  findByIds(ids: readonly IdType[]): Promise<Saved<User>[]>

  /**
   * Finds the users with the given usernames. Usernames with no user are skipped.
   */
  findByUsernames(usernames: readonly string[]): Promise<Saved<User>[]>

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
