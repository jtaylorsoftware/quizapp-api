import { Router } from 'express'

import QuizController from 'controllers/quiz'
import ResultController from 'controllers/result'
import UserController from 'controllers/user'
import quizRoutes from './quiz'
import resultRoutes from './result'
import userRoutes from './user'
import { apiVersion } from './versioning'

/** API versions served, each at `/v<n>`. */
export const SUPPORTED_VERSIONS = [2, 3]

export interface Controllers {
  quiz: QuizController
  result: ResultController
  user: UserController
}

/**
 * Mounts the shared resource routers once per supported version. The version
 * is only recorded here; handlers are picked per version by `versioned`.
 */
export default function apiRouter(c: Controllers): Router {
  const resources = Router()
  resources.use('/quizzes', quizRoutes(c.quiz))
  resources.use('/results', resultRoutes(c.result))
  resources.use('/users', userRoutes(c.user))

  const api = Router()
  for (const version of SUPPORTED_VERSIONS) {
    api.use(`/v${version}`, apiVersion(version), resources)
  }
  return api
}
