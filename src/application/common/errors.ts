export type ValidationError = {
  field?: string | null
  index?: number
  message?: string
  value?: any
  expected?: any
}

/**
 * Generic error base class that adds a `name` field equal to the class name.
 */
abstract class BaseServiceError extends Error {
  constructor(public readonly detail: string) {
    super(detail)
    this.name = new.target.name
  }
}

/**
 * Generic error thrown when an identified resource could not be retrieved.
 */
export class PermissionError extends BaseServiceError {
  constructor(detail = 'You do not have permission to access this resource') {
    super(detail)
  }
}

/**
 * Error thrown when an auth token is received and is valid, but the user
 * could not be found.
 */
export class AuthUserNotFoundError extends BaseServiceError {
  constructor(detail = 'Requested resource was not found') {
    super(detail)
  }
}

/**
 * Generic error thrown when an identified resource could not be found.
 */
export class NotFoundError extends BaseServiceError {
  constructor(detail = 'Requested resource was not found') {
    super(detail)
  }
}

/**
 * Generic error thrown whenever some internal service invariant is invalidated,
 * such as persisted quizzes having no questions or a persisted quiz's owner
 * not existing.
 */
export class ServiceInvariantError extends BaseServiceError {
  constructor(detail = 'Request could not be processed') {
    super(detail)
  }
}

/**
 * Base class for a business rule that rejects a request. It carries the errors to
 * report, so `error-handler.ts` can send them in the response body.
 */
export abstract class RejectedRequestError extends BaseServiceError {
  constructor(public readonly errors: readonly ValidationError[]) {
    super(errors[0]?.message ?? 'Request could not be processed')
  }
}

/**
 * Error thrown when sign-in credentials don't match a user: an unknown username or a
 * wrong password. Its error doesn't say which; `wrong` records it for v2, which
 * did say.
 */
export class InvalidCredentialsError extends RejectedRequestError {
  constructor(public readonly wrong: 'username' | 'password') {
    super([{ message: 'Invalid username or password.' }])
  }
}

/**
 * Error thrown when the current password sent to confirm a change to the account
 * isn't the user's password.
 */
export class IncorrectPasswordError extends RejectedRequestError {
  constructor() {
    super([
      { field: 'currentPassword', message: 'Current password is incorrect.' },
    ])
  }
}

/**
 * Error thrown when a request conflicts with saved data, such as an email that's
 * already in use, a second response to a quiz that allows only one, or quiz edits
 * that would invalidate results already graded.
 */
export class ConflictError extends RejectedRequestError {}

/**
 * Error thrown when a request targets something that is no longer available, such
 * as a quiz past its expiration.
 */
export class ExpiredError extends RejectedRequestError {}

/**
 * Error thrown when a request is well-formed but its values break a rule that
 * depends on saved data, such as answers that don't fit their quiz's questions.
 */
export class DomainValidationError extends RejectedRequestError {}
