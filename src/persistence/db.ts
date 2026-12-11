import { Collection, Db, MongoClient } from 'mongodb'
import Quiz from 'persistence/quizzes/quiz-model'
import User from 'persistence/users/user-model'
import Result from 'persistence/results/result-model'

export interface DbConfig {
  url: string
}

export interface DbConnection {
  client: MongoClient
  db: Db
}

export interface Database extends DbConnection {
  quizzes: Collection<Quiz>
  users: Collection<User>
  results: Collection<Result>
}

export default async function connectToDb(
  config: DbConfig
): Promise<DbConnection> {
  const client = new MongoClient(config.url)
  await client.connect()
  return { client, db: client.db() }
}

async function tryConnectToDb(config: DbConfig): Promise<DbConnection> {
  let attempts = 1
  let error: any
  while (attempts <= 3) {
    try {
      return await connectToDb(config)
    } catch (err) {
      error = err
      console.error(`(${attempts}) Could not connect to mongodb: ${error}`)
    }
    attempts += 1
  }
  // Throw the latest error after failing all attempts
  throw error
}

/**
 * Connects to MongoDB (retrying a few times), and ensures the indexes the
 * repositories rely on exist.
 */
export async function openDatabase(config: DbConfig): Promise<Database> {
  const { client, db } = await tryConnectToDb(config)
  const quizzes = db.collection<Quiz>('quizzes')
  const users = db.collection<User>('users')
  const results = db.collection<Result>('results')

  // Support paged "by user/quiz, newest first" queries (no-op if they already exist)
  await Promise.all([
    quizzes.createIndex({ user: 1, _id: -1 }),
    results.createIndex({ user: 1, _id: -1 }),
    results.createIndex({ quiz: 1, _id: -1 }),
  ])

  return { client, db, quizzes, users, results }
}
