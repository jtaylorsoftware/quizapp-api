import { Collection, Db, MongoClient } from 'mongodb'
import { Service } from 'express-di'
import connectToDb, { DbConnection } from 'database/db'
import Quiz from 'models/quiz'
import User from 'models/user'
import Result from 'models/result'

async function tryConnectToDb(): Promise<DbConnection> {
  let attempts = 1
  let error: any
  while (attempts <= 3) {
    try {
      return await connectToDb({ url: process.env.DB_URL as string })
    } catch (err) {
      error = err
      console.error(`(${attempts}) Could not connect to mongodb: ${error}`)
    }
    attempts += 1
  }
  // Throw the latest error after failing all attempts
  throw error
}

@Service()
export default class DbService {
  quizzes!: Collection<Quiz>
  users!: Collection<User>
  results!: Collection<Result>
  client!: MongoClient
  db!: Db
  async onInit() {
    const { client, db } = await tryConnectToDb()
    this.client = client
    this.db = db
    this.quizzes = db.collection('quizzes')
    this.users = db.collection('users')
    this.results = db.collection('results')

    // Support paged "by user/quiz, newest first" queries (no-op if they already exist)
    await Promise.all([
      this.quizzes.createIndex({ user: 1, _id: -1 }),
      this.results.createIndex({ user: 1, _id: -1 }),
      this.results.createIndex({ quiz: 1, _id: -1 }),
    ])
  }
}
