import { UserRole } from 'persistence/users/user-model'
import { IdType } from 'domain/common/entity-id'

/**
 * An application user, which includes teachers and students.
 */
export default interface User {
  /** Uniquely identifies the user; set once it is saved. */
  readonly id?: IdType
  /** When the user registered, as an ISO-8601 string; set once it is saved. */
  readonly date?: string
  /** The user-facing identifier for this user. */
  readonly username: string
  readonly email: string
  /** bcrypt hash of the user-supplied password. */
  readonly password: string
  /** Determines the user's permissions. */
  readonly role: UserRole
}
