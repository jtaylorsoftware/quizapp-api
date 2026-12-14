import { z } from 'zod'

import { ALLOWED_ROLES_ANY } from 'domain/users/user'
import {
  AuthorizeUserRequest,
  ChangeEmailRequest,
  ChangePasswordRequest,
  RegisterUserRequest,
} from 'application/users/dto/user'

export const MIN_USERNAME_LEN = 5
export const MAX_USERNAME_LEN = 12
export const MIN_PASSWORD_LEN = 8
export const MAX_PASSWORD_LEN = 20
const MAX_AUTH_FIELD_LEN = 50

const USERNAME_MESSAGE = `Username field must an alphanumeric string between ${MIN_USERNAME_LEN} and ${MAX_USERNAME_LEN} characters.`
const PASSWORD_MESSAGE = `Password field must be between ${MIN_PASSWORD_LEN} and ${MAX_PASSWORD_LEN} characters long.`

/** A registered username. Quizzes reuse it for `allowedUsers`. */
export const checkUsername = z
  .string({ error: USERNAME_MESSAGE })
  .min(MIN_USERNAME_LEN, { error: USERNAME_MESSAGE })
  .max(MAX_USERNAME_LEN, { error: USERNAME_MESSAGE })
  .regex(/^[a-z0-9]+$/i, { error: USERNAME_MESSAGE })

export const isValidUsername = (username: unknown) =>
  checkUsername.safeParse(username).success

export const checkPassword = z
  .string({ error: PASSWORD_MESSAGE })
  .min(MIN_PASSWORD_LEN, { error: PASSWORD_MESSAGE })
  .max(MAX_PASSWORD_LEN, { error: PASSWORD_MESSAGE })

export const checkEmail = z.email({
  error: 'Email field must be in the form of a valid email',
})

export const checkRole = z.enum(ALLOWED_ROLES_ANY, {
  error: `Role must be one of: ${ALLOWED_ROLES_ANY.join(', ')}`,
})

/** A login field: any string up to the length limit, so the login check decides. */
const authField = (error: string) =>
  z.string({ error }).min(1, { error }).max(MAX_AUTH_FIELD_LEN, { error })

export const registerUserBody = z.object({
  username: checkUsername,
  email: checkEmail,
  password: checkPassword,
  role: checkRole,
} satisfies Record<keyof RegisterUserRequest, z.ZodType>)

export const authorizeUserBody = z.object({
  username: authField('Please enter your username.'),
  password: authField('Please enter your password.'),
} satisfies Record<keyof AuthorizeUserRequest, z.ZodType>)

export const changeEmailBody = z.object({
  email: checkEmail,
} satisfies Record<keyof ChangeEmailRequest, z.ZodType>)

export const changePasswordBody = z.object({
  password: checkPassword,
} satisfies Record<keyof ChangePasswordRequest, z.ZodType>)
