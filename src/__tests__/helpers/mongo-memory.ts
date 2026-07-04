import { Db, MongoClient } from 'mongodb'
import { MongoMemoryServer } from 'mongodb-memory-server'

export type MongoMemoryContext = {
  server: MongoMemoryServer
  client: MongoClient
  db: Db
}

export async function startMongoMemoryServer(
  dbName: string
): Promise<MongoMemoryContext> {
  const server = await MongoMemoryServer.create()
  const client = await MongoClient.connect(server.getUri())
  const db = client.db(dbName)

  return {
    server,
    client,
    db,
  }
}

export async function stopMongoMemoryServer(
  context: MongoMemoryContext
): Promise<void> {
  await context.client.close()
  await context.server.stop()
}
