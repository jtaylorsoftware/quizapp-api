import { ObjectId, WithId } from 'mongodb'
import User, { UserRole } from 'models/user'

// ---- Requests ----

/**
 * Body of `POST /users`.
 */
export interface RegisterUserRequest {
  username: string
  email: string
  password: string
  role: UserRole
}

/**
 * Body of `POST /users/auth`.
 */
export interface AuthorizeUserRequest {
  username: string
  password: string
}

/**
 * Body of `PUT /users/me/email`.
 */
export interface ChangeEmailRequest {
  email: string
}

/**
 * Body of `PUT /users/me/password`.
 */
export interface ChangePasswordRequest {
  password: string
}

// ---- Responses ----

/**
 * The signed-in user's own data, returned by `GET /api/v3/users/me`.
 */
export interface UserProfileResponse {
  _id: string
  date: string
  username: string
  email: string
  role: UserRole
}

/**
 * Any user's public data, returned by `GET /api/v3/users/:id`.
 */
export interface PublicUserResponse {
  _id: string
  username: string
  role: UserRole
}

/**
 * The signed-in user's own data, returned by `GET /api/v2/users/me`. Same as
 * {@link UserProfileResponse} plus the ids of the user's quizzes and results.
 */
export interface UserProfileResponseV2 extends UserProfileResponse {
  /** Ids of the quizzes the user created, oldest first. */
  quizzes: string[]
  /** Ids of the results the user submitted, oldest first. */
  results: string[]
}

/**
 * Any user's public data, returned by `GET /api/v2/users/:id`. Same as
 * {@link PublicUserResponse} plus the ids of the user's quizzes.
 */
export interface PublicUserResponseV2 extends PublicUserResponse {
  /** Ids of the quizzes the user created, oldest first. */
  quizzes: string[]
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

export function toUserProfileResponseV2(
  profile: UserProfileResponse,
  quizIds: ObjectId[],
  resultIds: ObjectId[]
): UserProfileResponseV2 {
  return {
    ...profile,
    quizzes: quizIds.map((id) => id.toHexString()),
    results: resultIds.map((id) => id.toHexString()),
  }
}

export function toPublicUserResponseV2(
  user: PublicUserResponse,
  quizIds: ObjectId[]
): PublicUserResponseV2 {
  return {
    ...user,
    quizzes: quizIds.map((id) => id.toHexString()),
  }
}
