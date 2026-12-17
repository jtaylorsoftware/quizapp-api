import request from 'supertest'

import express from 'express'
import mongo, { ObjectId } from 'mongodb'

import bootstrap from 'bootstrap-app'

import User from 'persistence/users/user-model'
import Quiz from 'persistence/quizzes/quiz-model'

import {
  teacherA,
  studentB,
  clearTestData,
  loadTestData,
  users,
  teacherAQuizzes,
} from '../data'

describe('/api/v3/results', () => {
  let dbClient: mongo.MongoClient
  let app: express.Express

  let db: mongo.Db
  let usersCol: mongo.Collection<User>
  let quizzesCol: mongo.Collection<Quiz>

  beforeAll(async () => {
    ;({ client: dbClient, app: app } = await bootstrap())
    db = await dbClient.db()
    await loadTestData(db)
    usersCol = db.collection('users')
    quizzesCol = db.collection('quizzes')
  })

  afterAll(async () => {
    await clearTestData(db)
    await dbClient.close()
  })

  describe('GET /', () => {
    const username = teacherA.username
    const password = 'password'
    let token = ''
    let quizIds: string[] = []

    const get = (
      quizId?: string,
      userId?: string,
      token?: string,
      format?: string
    ) => {
      const url = `/api/v3/results${quizId != null ? '?quiz=' + quizId : ''}${
        userId != null ? `&user=${userId}` : ''
      }${format != null ? `&format=${format}` : ''}`

      return request(app)
        .get(url)
        .set('x-auth-token', token ?? '')
    }

    beforeAll(async () => {
      // Set up the test harness by authenticating as the teacher user
      // and saving their token, so requests are made as the teacher by default.
      let res = await request(app)
        .post('/api/v3/users/auth')
        .send({ username, password })
      ;({ token } = res.body)

      quizIds = teacherAQuizzes.map((quiz) => quiz._id!.toString())
    })

    it('if no auth token in request returns status 401', async () => {
      await get('abc', '123').expect(401)
    })

    it('if no quiz id in request returns status 400', async () => {
      await get(undefined, undefined, token).expect(400)
    })

    it('if the quiz id is repeated returns status 400 and a quiz error', async () => {
      const res = await request(app)
        .get(`/api/v3/results?quiz=${quizIds[0]}&quiz=${quizIds[0]}`)
        .set('x-auth-token', token)
        .expect(400)
      expect(res.body.errors).toEqual([
        expect.objectContaining({
          field: 'quiz',
          message: 'Quiz id must be a string',
        }),
      ])
    })

    it('if userId is in the query, returns just the result for the user', async () => {
      // @ts-ignore
      let res = await get(
        quizIds[0],
        users.studentA._id!.toString(),
        token
      ).expect(200)
      expect(res.body.user).toEqual(users.studentA._id!.toString())
      expect(res.body).toHaveProperty('id')
      expect(res.body).not.toHaveProperty('_id')
    })

    it('if userId is in the query, returns status 200 to the user who submitted the result', async () => {
      const res = await request(app)
        .post('/api/v3/users/auth')
        .send({ username: studentB.username, password })
      const studentBId = users.studentB._id!.toString()

      const result = await get(quizIds[1], studentBId, res.body.token).expect(
        200
      )
      expect(result.body.user).toEqual(studentBId)
    })

    it('if userId is in the query and the user has no result for the quiz, returns status 404', async () => {
      // studentB's only result is for the second quiz
      const res = await get(
        quizIds[0],
        users.studentB._id!.toString(),
        token
      ).expect(404)
      expect(res.body.errors[0].message).toEqual('Result could not be found')
    })

    it('if userId is in the query and the request user neither submitted the result nor owns the quiz, returns status 403', async () => {
      const res = await request(app)
        .post('/api/v3/users/auth')
        .send({ username: studentB.username, password })

      const result = await get(
        quizIds[0],
        users.studentA._id!.toString(),
        res.body.token
      ).expect(403)
      expect(result.body.errors[0].message).toEqual(
        'You do not have permission to view this result'
      )
    })

    it('returns results without answers or scores if user does not own quiz, format=full, quiz results not published', async () => {
      // Get the token for a different user that doesn't own the quiz
      let authRes = await request(app)
        .post('/api/v3/users/auth')
        .send({ username: studentB.username, password })
      let { token: testToken } = authRes.body

      const studentId = users.studentB._id!.toString()

      // quizIds[1] has publishResults set to false
      let resultRes = await get(
        quizIds[1],
        studentId,
        testToken,
        'full'
      ).expect(200)

      // A single result should be returned since userId is in query, so results should not be an array
      expect(resultRes.body.items).not.toBeDefined()

      const result = resultRes.body
      expect(result).not.toHaveProperty('answers')
      expect(result).not.toHaveProperty('score')
    })

    it('returns results without answers or scores if user does not own quiz, format=listing, quiz results not published', async () => {
      // Get the token for a different user that doesn't own the quiz
      let authRes = await request(app)
        .post('/api/v3/users/auth')
        .send({ username: studentB.username, password })
      let { token: testToken } = authRes.body

      const studentId = users.studentB._id!.toString()

      // quizIds[1] has publishResults set to false
      let resultRes = await get(
        quizIds[1],
        studentId,
        testToken,
        'listing'
      ).expect(200)

      // A single result should be returned since userId is in query, so results should not be an array
      expect(resultRes.body.items).not.toBeDefined()

      const result = resultRes.body
      expect(result).not.toHaveProperty('answers')
      expect(result).not.toHaveProperty('score')
    })
  })

  describe('GET /quizzes/:id/results', () => {
    const password = 'password'
    let token = ''
    let quizIds: string[] = []

    const get = (quizId: string, token?: string, qs?: string) =>
      request(app)
        .get(`/api/v3/quizzes/${quizId}/results${qs != null ? '?' + qs : ''}`)
        .set('x-auth-token', token ?? '')

    // @ts-ignore
    const expectResult = (result, { answers }: { answers: boolean }) => {
      expect(result).toHaveProperty('id')
      expect(result).not.toHaveProperty('_id')
      if (answers) {
        expect(result).toHaveProperty('answers')
      } else {
        expect(result).not.toHaveProperty('answers')
      }
      expect(result).toHaveProperty('score')
    }

    beforeAll(async () => {
      // Requests are made as the teacher who owns the quizzes by default
      const res = await request(app)
        .post('/api/v3/users/auth')
        .send({ username: teacherA.username, password })
      ;({ token } = res.body)

      quizIds = teacherAQuizzes.map((quiz) => quiz._id!.toString())
    })

    it('if no auth token in request returns status 401', async () => {
      await get(quizIds[0]).expect(401)
    })

    it('if the user does not own the quiz returns status 403', async () => {
      const authRes = await request(app)
        .post('/api/v3/users/auth')
        .send({ username: studentB.username, password })

      const res = await get(quizIds[0], authRes.body.token).expect(403)
      expect(res.body.errors[0].message).toEqual(
        'You do not have permission to view these results'
      )
    })

    it("if the quiz doesn't exist returns status 404", async () => {
      const res = await get(new ObjectId().toString(), token).expect(404)
      expect(res.body.errors[0].message).toEqual('Quiz could not be found')
    })

    it('if the quiz id is not a valid id returns status 404', async () => {
      const res = await get('abc', token).expect(404)
      expect(res.body.errors[0].message).toEqual('Resource could not be found')
    })

    it('if the format is invalid returns status 400 and a format error', async () => {
      const res = await get(quizIds[0], token, 'format=summary').expect(400)
      expect(res.body.errors[0].field).toEqual('format')
    })

    it("returns all of the quiz's results", async () => {
      // The first teacherA quiz has one result
      const res = await get(quizIds[0], token).expect(200)
      expect(res.body.items).toHaveLength(1)
    })

    it('returns the requested page with paging info', async () => {
      // The first teacherA quiz has one result
      let res = await get(quizIds[0], token, 'page=1&limit=1').expect(200)
      expect(res.body).toMatchObject({ total: 1, page: 1, limit: 1 })
      expect(res.body.items).toHaveLength(1)

      res = await get(quizIds[0], token, 'page=2&limit=1').expect(200)
      expect(res.body).toMatchObject({ items: [], total: 1, page: 2 })

      res = await get(quizIds[0], token, 'limit=101').expect(400)
      expect(res.body.errors[0].field).toEqual('limit')
    })

    it('returns full results by default or if format=full', async () => {
      let res = await get(quizIds[0], token).expect(200)
      expect(res.body.items).not.toHaveLength(0)
      // @ts-ignore
      res.body.items.forEach((r) => expectResult(r, { answers: true }))

      res = await get(quizIds[0], token, 'format=full').expect(200)
      expect(res.body.items).not.toHaveLength(0)
      // @ts-ignore
      res.body.items.forEach((r) => expectResult(r, { answers: true }))
    })

    it('returns answers and scores to the owner if format=full and the quiz results are not published', async () => {
      // quizIds[1] has publishResults set to false
      const res = await get(quizIds[1], token, 'format=full').expect(200)
      expect(res.body.items).not.toHaveLength(0)
      // @ts-ignore
      res.body.items.forEach((r) => expectResult(r, { answers: true }))
    })

    it('returns listings if format=listing', async () => {
      const res = await get(quizIds[0], token, 'format=listing').expect(200)
      expect(res.body.items).not.toHaveLength(0)
      // @ts-ignore
      res.body.items.forEach((r) => expectResult(r, { answers: false }))
    })

    it('returns scores to the owner if format=listing and the quiz results are not published', async () => {
      // quizIds[1] has publishResults set to false
      const res = await get(quizIds[1], token, 'format=listing').expect(200)
      expect(res.body.items).not.toHaveLength(0)
      // @ts-ignore
      res.body.items.forEach((r) => expectResult(r, { answers: false }))
    })
  })

  describe('POST /', () => {
    const username = studentB.username
    const password = 'password'
    let token = ''

    const post = (quizId?: string, token?: string) => {
      const url = `/api/v3/results${quizId != null ? '?quiz=' + quizId : ''}`

      return request(app)
        .post(url)
        .set('x-auth-token', token ?? '')
    }

    beforeAll(async () => {
      let res = await request(app)
        .post('/api/v3/users/auth')
        .send({ username, password })

      ;({ token } = res.body)
    })

    it('if no auth token in request returns status 401', async () => {
      await post('abc').send().expect(401)
    })

    it('if no quiz id in request returns status 400', async () => {
      await post(undefined, token)
        .send({ answers: [{ type: 'MultipleChoice', choice: 0 }] })
        .expect(400)
    })

    it('if the quiz id is repeated returns status 400 and a quiz error', async () => {
      const quizId = teacherAQuizzes[0]._id!.toString()
      const res = await request(app)
        .post(`/api/v3/results?quiz=${quizId}&quiz=${quizId}`)
        .set('x-auth-token', token)
        .send({ answers: [{ type: 'MultipleChoice', choice: 0 }] })
        .expect(400)
      expect(res.body.errors).toEqual([
        expect.objectContaining({
          field: 'quiz',
          message: 'Quiz id must be a string',
        }),
      ])
    })

    it('if no answers are given returns status 400', async () => {
      // @ts-ignore
      await post(teacherAQuizzes[0]._id, token).send({}).expect(400)
    })

    it('if answer choice sent are not numbers returns status 400', async () => {
      // @ts-ignore
      await post(teacherAQuizzes[0]._id, token)
        .send({ answers: [{ type: 'MultipleChoice', choice: 'str' }] })
        .expect(400)
    })

    it('if several answers are invalid returns status 400 and an error for each, with its index', async () => {
      // @ts-ignore
      const res = await post(teacherAQuizzes[0]._id, token)
        .send({
          answers: [{ type: 'MultipleChoice', choice: -1 }, { choice: 0 }],
        })
        .expect(400)
      expect(res.body.errors).toHaveLength(2)
      expect(res.body.errors).toEqual(
        expect.arrayContaining([
          expect.objectContaining({
            field: 'answers',
            index: 0,
            message: 'Multiple-choice choice must be a non-negative integer',
          }),
          expect.objectContaining({
            field: 'answers',
            index: 1,
            message: 'Answer type must be one of: FillIn, MultipleChoice',
          }),
        ])
      )
    })

    it('if the quiz has expired returns status 410 and an expiration error', async () => {
      const expired = {
        ...teacherAQuizzes[0],
        _id: new ObjectId(),
        expiration: new Date(Date.now() - 60_000),
      }
      await quizzesCol.insertOne(expired as Quiz)

      const res = await post(expired._id.toHexString(), token)
        .send({ answers: [{ type: 'MultipleChoice', choice: 0 }] })
        .expect(410)
      expect(res.body.errors).toEqual([
        { field: null, message: 'Quiz has expired', value: null },
      ])
    })

    it('if the number of answers differs from the questions returns status 422', async () => {
      // @ts-ignore
      const res = await post(teacherAQuizzes[0]._id, token)
        .send({
          answers: [
            { type: 'MultipleChoice', choice: 0 },
            { type: 'MultipleChoice', choice: 0 },
          ],
        })
        .expect(422)
      expect(res.body.errors).toEqual([
        {
          field: 'answers',
          message: 'Answers length must equal questions length. Expected 1.',
          value: 2,
          expected: 1,
        },
      ])
    })

    it("if an answer doesn't fit its question returns status 422 and an error with its index", async () => {
      // @ts-ignore
      const res = await post(teacherAQuizzes[0]._id, token)
        .send({ answers: [{ type: 'MultipleChoice', choice: 5 }] })
        .expect(422)
      expect(res.body.errors).toEqual([
        {
          field: 'answers',
          index: 0,
          message: 'Answer choice must be between 0 and 1',
          value: 5,
        },
      ])
    })

    it('if answers are valid returns status 200', async () => {
      // @ts-ignore
      await post(teacherAQuizzes[0]._id, token)
        .send({ answers: [{ type: 'MultipleChoice', choice: 0 }] })
        .expect(200)
    })

    it('if result for user exists returns status 409 and an already responded error', async () => {
      // @ts-ignore
      const res = await post(teacherAQuizzes[1]._id, token)
        .send({ answers: [{ type: 'MultipleChoice', choice: 0 }] })
        .expect(409)
      expect(res.body.errors).toEqual([
        {
          field: null,
          message: 'You already responded to this quiz.',
          value: null,
        },
      ])
    })
  })
})
