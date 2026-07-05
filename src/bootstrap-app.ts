import { bootstrap, NextFunction, Request, Response } from 'express-di'

import { App } from 'app'

import DbService from 'services/db'

import QuizControllerV2 from 'controllers/v2/quiz'
import ResultControllerV2 from 'controllers/v2/result'
import UserControllerV2 from 'controllers/v2/user'

import QuizRepository from 'repositories/quiz'
import ResultRepository from 'repositories/result'
import UserRepository from 'repositories/user'

import QuizServiceV2 from 'services/v2/quiz'
import ResultServiceV2 from 'services/v2/result'
import UserServiceV2 from 'services/v2/user'
import { formatErrorResponse } from 'errors/response'
import { InvalidObjectIdError } from 'repositories/errors'
import {
  ServiceInvariantError,
  NotFoundError,
  PermissionError,
} from 'services/v2/errors'

export default async function () {
  const container = await bootstrap(
    App,
    [QuizControllerV2, ResultControllerV2, UserControllerV2],
    [
      DbService,

      UserRepository,
      QuizRepository,
      ResultRepository,

      UserServiceV2,
      QuizServiceV2,
      ResultServiceV2,
    ]
  )
  const app = container.application

  app.ex.use(errorHandler)

  const dbClient = container.get(DbService).db.client
  return { app: app.ex, client: dbClient, config: app.config }
}

const debug = require('debug')('middleware:errorHandler')

// Generic handler
function errorHandler(
  err: Error,
  req: Request,
  res: Response,
  next: NextFunction
) {
  debug(`${req.method.toUpperCase()} ${req.path} => ${err.stack}`)

  if (err instanceof InvalidObjectIdError) {
    return res.status(400).end()
  }

  if (err instanceof PermissionError) {
    return res.status(403).json(formatErrorResponse([{ message: err.detail }]))
  }

  if (err instanceof NotFoundError) {
    return res.status(404).json(formatErrorResponse([{ message: err.detail }]))
  }

  if (err instanceof ServiceInvariantError) {
    return res.status(500).json(formatErrorResponse([{ message: err.detail }]))
  }

  return res
    .status(500)
    .json(formatErrorResponse([{ message: 'An unexpected error occurred' }]))
}
