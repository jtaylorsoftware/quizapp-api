export type ValidationError = {
  field?: string | null
  index?: number
  message?: string
  value?: any
  expected?: any
}

abstract class BaseServiceError extends Error {
  constructor(public readonly detail: string) {
    super(detail)
    this.name = new.target.name
  }
}

export class PermissionError extends BaseServiceError {
  constructor(detail = 'You do not have permission to access this resource') {
    super(detail)
  }
}

export class NotFoundError extends BaseServiceError {
  constructor(detail = 'Requested resource was not found') {
    super(detail)
  }
}

export class ServiceInvariantError extends BaseServiceError {
  constructor(detail = 'Request could not be processed') {
    super(detail)
  }
}
