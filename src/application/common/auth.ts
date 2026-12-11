import { UserRole } from 'domain/users/user'

/**
 * The signed-in user's identity, carried in their JWT.
 */
export type Payload = {
  id: string
  name: string
  role: UserRole
}
