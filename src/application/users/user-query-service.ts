import { IdType } from 'domain/common/entity-id'
import {
  PublicUserResponse,
  UserProfileResponse,
} from 'application/users/dto/user'

/**
 * Reads users as responses, and the ids of what they created.
 */
export interface IUserQueryService {
  /**
   * Finds a user's own profile data.
   * @returns The profile, or `null` if there is no user with the id
   */
  findProfileById(userId: IdType): Promise<UserProfileResponse | null>

  /**
   * Finds a user's public data.
   * @returns The data, or `null` if there is no user with the id
   */
  findPublicById(userId: IdType): Promise<PublicUserResponse | null>

  /**
   * Gets the ids of all quizzes the user created, oldest first.
   */
  findQuizIds(userId: IdType): Promise<IdType[]>

  /**
   * Gets the ids of all results the user submitted, oldest first.
   */
  findResultIds(userId: IdType): Promise<IdType[]>
}
