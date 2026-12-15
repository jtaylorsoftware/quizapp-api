import { z } from 'zod'

import { ALLOWED_ROLES_ANY } from 'domain/users/user'
import {
  AuthorizeUserRequest,
  ChangeEmailRequest,
  ChangeEmailRequestV2,
  ChangePasswordRequest,
  ChangePasswordRequestV2,
  RegisterUserRequest,
} from 'application/users/dto/user'

export const MIN_USERNAME_LEN = 5
export const MAX_USERNAME_LEN = 12
export const MIN_PASSWORD_LEN = 8
/** Counted in UTF-8 bytes, below bcrypt's limit of 72 */
export const MAX_PASSWORD_BYTES = 64
/** v2 counted characters */
export const MAX_PASSWORD_LEN_V2 = 20
const MAX_AUTH_FIELD_LEN_V2 = 50

const USERNAME_MESSAGE = `Username field must an alphanumeric string between ${MIN_USERNAME_LEN} and ${MAX_USERNAME_LEN} characters.`
const PASSWORD_MESSAGE = `Password field must be at least ${MIN_PASSWORD_LEN} characters and at most ${MAX_PASSWORD_BYTES} bytes long.`
const PASSWORD_MESSAGE_V2 = `Password field must be between ${MIN_PASSWORD_LEN} and ${MAX_PASSWORD_LEN_V2} characters long.`

/**
 * A string at most `max` bytes long in UTF-8. The `.max` in characters, which a string
 * within the byte limit always meets, shows the limit in the OpenAPI documents.
 */
const maxBytes = (schema: z.ZodString, max: number, error: string) =>
  schema
    .max(max, { error })
    .refine((value) => Buffer.byteLength(value, 'utf8') <= max, { error })
    .describe(`At most ${max} bytes in UTF-8.`)

/** A registered username. Quizzes reuse it for `allowedUsers`. */
export const checkUsername = z
  .string({ error: USERNAME_MESSAGE })
  .min(MIN_USERNAME_LEN, { error: USERNAME_MESSAGE })
  .max(MAX_USERNAME_LEN, { error: USERNAME_MESSAGE })
  .regex(/^[a-zA-Z0-9]+$/, { error: USERNAME_MESSAGE })

export const checkPassword = maxBytes(
  z
    .string({ error: PASSWORD_MESSAGE })
    .min(MIN_PASSWORD_LEN, { error: PASSWORD_MESSAGE }),
  MAX_PASSWORD_BYTES,
  PASSWORD_MESSAGE
)

export const checkPasswordV2 = z
  .string({ error: PASSWORD_MESSAGE_V2 })
  .min(MIN_PASSWORD_LEN, { error: PASSWORD_MESSAGE_V2 })
  .max(MAX_PASSWORD_LEN_V2, { error: PASSWORD_MESSAGE_V2 })

export const checkEmail = z.email({
  error: 'Email field must be in the form of a valid email',
})

export const checkRole = z.enum(ALLOWED_ROLES_ANY, {
  error: `Role must be one of: ${ALLOWED_ROLES_ANY.join(', ')}`,
})

/**
 * A login field: any non-empty string up to the length limit, so the login check
 * decides. v3 allows any password a user can have.
 */
const authField = (error: string) => z.string({ error }).min(1, { error })
const usernameField = authField('Please enter your username.').max(
  MAX_AUTH_FIELD_LEN_V2,
  { error: 'Please enter your username.' }
)
const passwordField = (error: string) =>
  maxBytes(authField(error), MAX_PASSWORD_BYTES, error)

export const registerUserBody = z.object({
  username: checkUsername,
  email: checkEmail,
  password: checkPassword,
  role: checkRole,
} satisfies Record<keyof RegisterUserRequest, z.ZodType>)

export const registerUserBodyV2 = registerUserBody.extend({
  password: checkPasswordV2,
})

export const authorizeUserBody = z.object({
  username: usernameField,
  password: passwordField('Please enter your password.'),
} satisfies Record<keyof AuthorizeUserRequest, z.ZodType>)

export const authorizeUserBodyV2 = authorizeUserBody.extend({
  password: authField('Please enter your password.').max(
    MAX_AUTH_FIELD_LEN_V2,
    { error: 'Please enter your password.' }
  ),
})

const currentPassword = passwordField('Please enter your current password.')

export const changeEmailBody = z.object({
  email: checkEmail,
  currentPassword,
} satisfies Record<keyof ChangeEmailRequest, z.ZodType>)

export const changeEmailBodyV2 = z.object({
  email: checkEmail,
} satisfies Record<keyof ChangeEmailRequestV2, z.ZodType>)

export const changePasswordBody = z.object({
  password: checkPassword,
  currentPassword,
} satisfies Record<keyof ChangePasswordRequest, z.ZodType>)

export const changePasswordBodyV2 = z.object({
  password: checkPasswordV2,
} satisfies Record<keyof ChangePasswordRequestV2, z.ZodType>)
