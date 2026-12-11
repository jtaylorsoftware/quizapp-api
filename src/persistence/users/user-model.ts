import Model from 'persistence/common/model'

export type UserRole = 'teacher' | 'student'
export const ALLOWED_ROLES_ANY: UserRole[] = ['teacher', 'student']

/**
 * Represents a stored user document.
 * @param username The user-facing identifier for this user
 * @param email The email address for this user
 * @param password bcrypt hash of the user-supplied password
 * @param role The user's role in the application, which determines their permissions.
 */
export default class User extends Model {
  constructor(
    public username: string,
    public email: string,
    public password: string,
    public role: UserRole
  ) {
    super()
  }
}
