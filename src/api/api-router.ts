import { Router } from 'express'

import QuizController from 'api/quizzes/quiz-controller'
import ResultController from 'api/results/result-controller'
import UserController from 'api/users/user-controller'
import quizRoutes from 'api/quizzes/quiz-routes'
import { quizResultRoutes, resultRoutesV2 } from 'api/results/result-router'
import userRoutes from 'api/users/user-routes'
import { apiVersion } from 'api/common/versioning'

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
  resources.use('/quizzes/:id/results', quizResultRoutes(c.result))
  resources.use('/results', resultRoutesV2(c.result))
  resources.use('/users', userRoutes(c.user))

  const api = Router()
  for (const version of SUPPORTED_VERSIONS) {
    api.use(`/v${version}`, apiVersion(version), resources)
  }
  return api
}
