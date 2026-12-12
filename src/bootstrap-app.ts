import { Express } from 'express'
import { MongoClient } from 'mongodb'

import createApp, { APP_NAME } from './app'
import { openDatabase } from 'persistence/db'

import QuizController from 'api/quizzes/quiz-controller'
import ResultController from 'api/results/result-controller'
import UserController from 'api/users/user-controller'

import QuizRepository from 'persistence/quizzes/quiz-repository'
import ResultRepository from 'persistence/results/result-repository'
import UserRepository from 'persistence/users/user-repository'
import QuizQueryService from 'persistence/quizzes/quiz-query-service'
import ResultQueryService from 'persistence/results/result-query-service'
import UserQueryService from 'persistence/users/user-query-service'

import QuizService from 'application/quizzes/quiz-service'
import ResultService from 'application/results/result-service'
import UserService from 'application/users/user-service'

export interface BootstrapResult {
  app: Express
  client: MongoClient
  config: { name: string }
}

/**
 * Composition root: connects to the database and wires repositories, query
 * services, services and controllers into the Express app.
 */
export default async function bootstrap(): Promise<BootstrapResult> {
  const database = await openDatabase({ url: process.env.DB_URL as string })

  const quizRepo = new QuizRepository(database.quizzes)
  const resultRepo = new ResultRepository(database.results)
  const userRepo = new UserRepository(database.users)

  const { quizzes, results, users } = database
  const quizQueries = new QuizQueryService(quizzes, results, users)
  const resultQueries = new ResultQueryService(results, quizzes, users)
  const userQueries = new UserQueryService(users, quizzes, results)

  const quizService = new QuizService(
    quizRepo,
    userRepo,
    resultRepo,
    quizQueries
  )
  const resultService = new ResultService(quizRepo, resultRepo, resultQueries)
  const userService = new UserService(userRepo, quizRepo, resultRepo)

  const app = createApp({
    quiz: new QuizController(quizService, quizQueries),
    result: new ResultController(resultService, resultQueries),
    user: new UserController(
      userService,
      quizQueries,
      resultQueries,
      userQueries
    ),
  })

  return { app, client: database.client, config: { name: APP_NAME } }
}
