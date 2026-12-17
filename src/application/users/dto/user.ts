import User from 'domain/users/user'
import Saved from 'domain/common/saved'
import { UserRole } from 'domain/users/user'
import { ResponseV2, toResponseV2 } from 'application/common/dto'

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
  /** The user's password, to confirm the change */
  currentPassword: string
}

/**
 * Body of `PUT /users/me/password`.
 */
export interface ChangePasswordRequest {
  password: string
  /** The user's password before the change, to confirm it */
  currentPassword: string
}

/**
 * Body of `PUT /api/v2/users/me/email`, which doesn't ask for the current password.
 */
export type ChangeEmailRequestV2 = Omit<ChangeEmailRequest, 'currentPassword'>

/**
 * Body of `PUT /api/v2/users/me/password`, which doesn't ask for the current password.
 */
export type ChangePasswordRequestV2 = Omit<
  ChangePasswordRequest,
  'currentPassword'
>

// ---- Responses ----

/**
 * The signed-in user's own data, returned by `GET /api/v3/users/me`.
 */
export interface UserProfileResponse {
  id: string
  createdAt: string
  username: string
  email: string
  role: UserRole
}

/**
 * Any user's public data, returned by `GET /api/v3/users/:id`.
 */
export interface PublicUserResponse {
  id: string
  username: string
  role: UserRole
}

/**
 * The signed-in user's own data, returned by `GET /api/v2/users/me`. Same as
 * {@link UserProfileResponse} with its id as `_id` and its `createdAt` as
 * `date`, plus the ids of the user's quizzes and results.
 */
export type UserProfileResponseV2 = ResponseV2<UserProfileResponse> & {
  /** Ids of the quizzes the user created, oldest first. */
  quizzes: string[]
  /** Ids of the results the user submitted, oldest first. */
  results: string[]
}

/**
 * Any user's public data, returned by `GET /api/v2/users/:id`. Same as
 * {@link PublicUserResponse} with its id as `_id`, plus the ids of the user's
 * quizzes.
 */
export type PublicUserResponseV2 = ResponseV2<PublicUserResponse> & {
  /** Ids of the quizzes the user created, oldest first. */
  quizzes: string[]
}

// ---- Converters ----

export function toUserProfileResponse(user: Saved<User>): UserProfileResponse {
  return {
    id: user.id,
    createdAt: user.createdAt.toISOString(),
    username: user.username,
    email: user.email,
    role: user.role,
  }
}

export function toPublicUserResponse(user: Saved<User>): PublicUserResponse {
  return {
    id: user.id,
    username: user.username,
    role: user.role,
  }
}

export function toUserProfileResponseV2(
  profile: UserProfileResponse,
  quizIds: string[],
  resultIds: string[]
): UserProfileResponseV2 {
  return {
    ...toResponseV2(profile),
    quizzes: quizIds,
    results: resultIds,
  }
}

export function toPublicUserResponseV2(
  user: PublicUserResponse,
  quizIds: string[]
): PublicUserResponseV2 {
  return {
    ...toResponseV2(user),
    quizzes: quizIds,
  }
}
