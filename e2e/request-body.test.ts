import request from 'supertest'

import express from 'express'
import mongo from 'mongodb'

import bootstrap from 'bootstrap-app'

describe('request body parsing', () => {
  let dbClient: mongo.MongoClient
  let app: express.Express

  beforeAll(async () => {
    ;({ client: dbClient, app } = await bootstrap())
  })

  afterAll(async () => {
    await dbClient.close()
  })

  it('returns 400 for malformed JSON', async () => {
    const res = await request(app)
      .post('/api/v3/users/auth')
      .set('content-type', 'application/json')
      .send('{"username": ')
      .expect(400)
    expect(res.body.errors[0].message).toEqual('Invalid JSON format')
  })

  it('returns 413 when the body is over the size limit', async () => {
    // express.json() defaults to a 100kb limit
    const res = await request(app)
      .post('/api/v3/users/auth')
      .send({ username: 'a'.repeat(200 * 1024), password: 'password' })
      .expect(413)
    expect(res.body.errors[0].message).toMatch(/too large/i)
  })

  it('returns 415 for an unsupported charset', async () => {
    const res = await request(app)
      .post('/api/v3/users/auth')
      .set('content-type', 'application/json; charset=klingon')
      .send(JSON.stringify({ username: 'a', password: 'b' }))
      .expect(415)
    expect(res.body.errors[0].message).toMatch(/charset/i)
  })
})
