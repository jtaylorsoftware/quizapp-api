import { NextFunction, Request, Response } from 'express'

import { formatErrorResponse } from 'api/common/error-response'
import { InvalidIdError } from 'domain/common/errors'
import {
  ServiceInvariantError,
  NotFoundError,
  PermissionError,
  AuthUserNotFoundError,
  InvalidCredentialsError,
  ConflictError,
  ExpiredError,
  DomainValidationError,
  IncorrectPasswordError,
} from 'application/common/errors'

const debug = require('debug')('middleware:errorHandler')

/**
 * A 4xx error from `http-errors` (used by body-parser) whose message is safe
 * to show the client, e.g. 413 for a body over the size limit.
 */
function isClientHttpError(err: unknown): err is Error & { status: number } {
  return (
    typeof err === 'object' &&
    err != null &&
    'status' in err &&
    typeof err.status === 'number' &&
    err.status >= 400 &&
    err.status < 500 &&
    'expose' in err &&
    err.expose === true
  )
}

/**
 * Turns errors thrown by handlers into JSON error responses.
 */
export default function errorHandler(
  err: Error,
  req: Request,
  res: Response,
  _next: NextFunction
) {
  debug(`${req.method.toUpperCase()} ${req.path} => ${err.stack}`)

  // An id that isn't valid can't name anything, so v3 reports it like a missing resource
  if (err instanceof InvalidIdError) {
    if ((req.apiVersion ?? 2) < 3) {
      return res.status(400).end()
    }
    return res
      .status(404)
      .json(formatErrorResponse([{ message: 'Resource could not be found' }]))
  }

  if (err instanceof InvalidCredentialsError) {
    return res.status(401).json(formatErrorResponse(err.errors))
  }

  if (err instanceof AuthUserNotFoundError) {
    return res.status(401).json(formatErrorResponse([{ message: err.detail }]))
  }

  if (err instanceof IncorrectPasswordError) {
    return res.status(403).json(formatErrorResponse(err.errors))
  }

  if (err instanceof PermissionError) {
    return res.status(403).json(formatErrorResponse([{ message: err.detail }]))
  }

  if (err instanceof NotFoundError) {
    return res.status(404).json(formatErrorResponse([{ message: err.detail }]))
  }

  if (err instanceof ConflictError) {
    return res.status(409).json(formatErrorResponse(err.errors))
  }

  if (err instanceof ExpiredError) {
    return res.status(410).json(formatErrorResponse(err.errors))
  }

  if (err instanceof DomainValidationError) {
    return res.status(422).json(formatErrorResponse(err.errors))
  }

  if (err instanceof ServiceInvariantError) {
    return res.status(500).json(formatErrorResponse([{ message: err.detail }]))
  }

  if (isClientHttpError(err)) {
    return res
      .status(err.status)
      .json(formatErrorResponse([{ message: err.message }]))
  }

  return res
    .status(500)
    .json(formatErrorResponse([{ message: 'An unexpected error occurred' }]))
}
