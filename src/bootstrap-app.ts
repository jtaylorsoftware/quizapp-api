import { Express } from 'express'
import { MongoClient } from 'mongodb'

import createApp, { APP_NAME } from 'app'
import { openDatabase } from 'database/db'

import QuizController from 'controllers/quiz'
import ResultController from 'controllers/result'
import UserController from 'controllers/user'

import QuizRepository from 'repositories/quiz'
import ResultRepository from 'repositories/result'
import UserRepository from 'repositories/user'

import QuizService from 'services/quiz'
import ResultService from 'services/result'
import UserService from 'services/user'

export interface BootstrapResult {
  app: Express
  client: MongoClient
  config: { name: string }
}

/**
 * Composition root: connects to the database and wires repositories,
 * services and controllers into the Express app.
 */
export default async function bootstrap(): Promise<BootstrapResult> {
  const database = await openDatabase({ url: process.env.DB_URL as string })

  const quizRepo = new QuizRepository(database.quizzes)
  const resultRepo = new ResultRepository(database.results)
  const userRepo = new UserRepository(database.users)

  const quizService = new QuizService(quizRepo, userRepo, resultRepo)
  const resultService = new ResultService(quizRepo, resultRepo, userRepo)
  const userService = new UserService(userRepo, quizRepo, resultRepo)

  const app = createApp({
    quiz: new QuizController(quizService),
    result: new ResultController(resultService),
    user: new UserController(quizService, resultService, userService),
  })

  return { app, client: database.client, config: { name: APP_NAME } }
}
