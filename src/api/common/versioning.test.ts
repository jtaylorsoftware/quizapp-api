import express, { RequestHandler } from 'express'
import request from 'supertest'

import { apiVersion, versioned } from './versioning'

const reply =
  (body: string): RequestHandler =>
  (_req, res) => {
    res.send(body)
  }

function appFor(handler: RequestHandler) {
  const app = express()
  for (const v of [2, 3, 4]) {
    const router = express.Router()
    router.get('/thing/:id', handler)
    app.use(`/v${v}`, apiVersion(v), router)
  }
  app.use((_req, res) => {
    res.status(404).send('not found')
  })
  return app
}

describe('versioned', () => {
  it('runs the chain for the exact requested version', async () => {
    const app = appFor(versioned({ 2: [reply('two')], 3: [reply('three')] }))
    await request(app).get('/v2/thing/1').expect(200, 'two')
    await request(app).get('/v3/thing/1').expect(200, 'three')
  })

  it('falls back to the highest version below the requested one', async () => {
    const app = appFor(versioned({ 2: [reply('two')], 3: [reply('three')] }))
    await request(app).get('/v4/thing/1').expect(200, 'three')
  })

  it('keeps serving a v2-only chain to later versions', async () => {
    const app = appFor(versioned({ 2: [reply('two')] }))
    await request(app).get('/v3/thing/1').expect(200, 'two')
  })

  it('continues to the next route when no chain applies', async () => {
    const app = appFor(versioned({ 3: [reply('three')] }))
    await request(app).get('/v2/thing/1').expect(404, 'not found')
  })

  it('continues to the next route from a version whose chain is null', async () => {
    const app = appFor(versioned({ 2: [reply('two')], 3: null }))
    await request(app).get('/v2/thing/1').expect(200, 'two')
    await request(app).get('/v3/thing/1').expect(404, 'not found')
    await request(app).get('/v4/thing/1').expect(404, 'not found')
  })

  it('runs every middleware in the chain and keeps route params', async () => {
    const tag: RequestHandler = (req, _res, next) => {
      req.headers['x-tag'] = 'tagged'
      next()
    }
    const echo: RequestHandler = (req, res) => {
      res.send(`${req.headers['x-tag']}:${req.params.id}`)
    }
    const app = appFor(versioned({ 3: [tag, echo] }))
    await request(app).get('/v3/thing/42').expect(200, 'tagged:42')
  })
})
