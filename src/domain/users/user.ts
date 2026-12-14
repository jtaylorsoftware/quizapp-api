import { IdType } from 'domain/common/entity-id'

export type UserRole = 'teacher' | 'student'
export const ALLOWED_ROLES_ANY: UserRole[] = ['teacher', 'student']

/**
 * An application user, which includes teachers and students.
 */
export default interface User {
  /** Uniquely identifies the user; set once it is saved. */
  readonly id?: IdType
  /** When the user registered; set once it is saved. */
  readonly createdAt?: Date
  /** When the user was last changed; set once it is saved, and on every update. */
  readonly updatedAt?: Date
  /** The user-facing identifier for this user. */
  readonly username: string
  readonly email: string
  /** bcrypt hash of the user-supplied password. */
  readonly password: string
  /** Determines the user's permissions. */
  readonly role: UserRole
}
