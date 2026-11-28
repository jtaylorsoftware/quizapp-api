import { WithId } from 'mongodb'
import User, { UserRole } from 'models/user'

// ---- Requests ----

/**
 * Body of `POST /api/v2/users`.
 */
export interface RegisterUserRequest {
  username: string
  email: string
  password: string
  role: UserRole
}

/**
 * Body of `POST /api/v2/users/auth`.
 */
export interface AuthorizeUserRequest {
  username: string
  password: string
}

/**
 * Body of `PUT /api/v2/users/me/email`.
 */
export interface ChangeEmailRequest {
  email: string
}

/**
 * Body of `PUT /api/v2/users/me/password`.
 */
export interface ChangePasswordRequest {
  password: string
}

// ---- Responses ----

/**
 * The signed-in user's own data, returned by `GET /api/v2/users/me`.
 */
export interface UserProfileResponse {
  _id: string
  date: string
  username: string
  email: string
  role: UserRole
}

/**
 * Any user's public data, returned by `GET /api/v2/users/:id`.
 */
export interface PublicUserResponse {
  _id: string
  username: string
  role: UserRole
}

// ---- Converters ----

export function toUserProfileResponse(user: WithId<User>): UserProfileResponse {
  return {
    _id: user._id.toHexString(),
    date: user.date,
    username: user.username,
    email: user.email,
    role: user.role,
  }
}

export function toPublicUserResponse(user: WithId<User>): PublicUserResponse {
  return {
    _id: user._id.toHexString(),
    username: user.username,
    role: user.role,
  }
}
