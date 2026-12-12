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
