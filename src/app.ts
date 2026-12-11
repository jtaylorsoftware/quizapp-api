import express, { Express, NextFunction, Request, Response } from 'express'
import helmet from 'helmet'
import cors from 'cors'
import path from 'path'

import { formatErrorResponse } from 'api/common/error-response'
import errorHandler from 'api/middleware/error-handler'
import { OpenApiConfig, serveOpenApi } from './openapi'
import apiRouter, { Controllers } from 'api/api-router'

export const APP_NAME = 'QuizApp'

const isProduction = process.env.NODE_ENV === 'production'

const openApiConfig: OpenApiConfig = {
  path: '/openapi',
  documents: [
    { name: 'v2', documentPath: path.resolve('openapi', 'openapi-v2.yaml') },
    { name: 'v3', documentPath: path.resolve('openapi', 'openapi-v3.yaml') },
  ],
  primary: 'v3',
}

/**
 * Builds the Express app around already-constructed controllers.
 */
export default function createApp(controllers: Controllers): Express {
  const app = express()

  app.use(helmet({ contentSecurityPolicy: false }))
  app.use(cors({ origin: isProduction ? process.env.ALLOWED_ORIGIN : '*' }))
  app.use(express.json())

  if (!isProduction) {
    serveOpenApi(app, openApiConfig)
  }

  // Malformed JSON bodies from express.json(). Other body-parsing errors (too
  // large, unsupported charset or encoding) go on to the error handler.
  app.use(
    (error: unknown, _req: Request, res: Response, next: NextFunction) => {
      if (error instanceof SyntaxError) {
        return res
          .status(400)
          .json(formatErrorResponse([{ message: 'Invalid JSON format' }]))
      }
      return next(error)
    }
  )

  app.use('/api', apiRouter(controllers))

  app.use(errorHandler)

  return app
}
