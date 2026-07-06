import { WithId } from 'mongodb'
import Model from './model'

export type UserWithoutPassword = Omit<WithId<User>, 'password'>

export type PublicUserView = Omit<
  UserWithoutPassword,
  'email' | 'date'
>

export type UserRole = 'teacher' | 'student'
export const ALLOWED_ROLES_ANY: UserRole[] = ['teacher', 'student']

/**
 * Represents a user document
 * @property username
 * @property email
 * @property password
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
