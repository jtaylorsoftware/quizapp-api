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

describe('v3 results', () => {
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

  describe('GET /results', () => {
    it('does not exist in v3', async () => {
      const authRes = await request(app)
        .post('/api/v3/users/auth')
        .send({ username: teacherA.username, password: 'password' })
      const quizId = teacherAQuizzes[0]._id!.toString()

      await request(app)
        .get(`/api/v3/results?quiz=${quizId}`)
        .set('x-auth-token', authRes.body.token)
        .expect(404)
    })
  })

  describe('GET /quizzes/:id/results/:userId', () => {
    const password = 'password'
    let token = ''
    let studentBToken = ''
    let quizIds: string[] = []
    const studentAId = users.studentA._id!.toString()
    const studentBId = users.studentB._id!.toString()

    const get = (
      quizId: string,
      userId: string,
      token?: string,
      format?: string
    ) =>
      request(app)
        .get(
          `/api/v3/quizzes/${quizId}/results/${userId}${
            format != null ? `?format=${format}` : ''
          }`
        )
        .set('x-auth-token', token ?? '')

    beforeAll(async () => {
      // Requests are made as the teacher who owns the quizzes by default
      let res = await request(app)
        .post('/api/v3/users/auth')
        .send({ username: teacherA.username, password })
      ;({ token } = res.body)

      res = await request(app)
        .post('/api/v3/users/auth')
        .send({ username: studentB.username, password })
      studentBToken = res.body.token

      quizIds = teacherAQuizzes.map((quiz) => quiz._id!.toString())
    })

    it('if no auth token in request returns status 401', async () => {
      await get(quizIds[0], studentAId).expect(401)
    })

    it('returns the result to the quiz owner', async () => {
      const res = await get(quizIds[0], studentAId, token).expect(200)
      expect(res.body.user).toEqual(studentAId)
      expect(res.body).toHaveProperty('id')
      expect(res.body).not.toHaveProperty('_id')
      expect(res.body).toHaveProperty('createdAt')
      expect(res.body).not.toHaveProperty('date')
    })

    it('returns the result to the user who submitted it', async () => {
      const res = await get(quizIds[1], studentBId, studentBToken).expect(200)
      expect(res.body.user).toEqual(studentBId)
    })

    it('if the user has no result for the quiz returns status 404', async () => {
      // studentB's only result is for the second quiz
      const res = await get(quizIds[0], studentBId, token).expect(404)
      expect(res.body.errors[0].message).toEqual('Result could not be found')
    })

    it("if the quiz doesn't exist returns status 404", async () => {
      const res = await get(
        new ObjectId().toString(),
        studentAId,
        token
      ).expect(404)
      expect(res.body.errors[0].message).toEqual('Result could not be found')
    })

    it('if either path id is not a valid id returns status 404', async () => {
      let res = await get('abc', studentAId, token).expect(404)
      expect(res.body.errors[0].message).toEqual('Resource could not be found')

      res = await get(quizIds[0], 'abc', token).expect(404)
      expect(res.body.errors[0].message).toEqual('Resource could not be found')
    })

    it('if the format is invalid returns status 400 and a format error', async () => {
      const res = await get(quizIds[0], studentAId, token, 'summary').expect(
        400
      )
      expect(res.body.errors[0].field).toEqual('format')
    })

    it('if the request user neither submitted the result nor owns the quiz returns status 403', async () => {
      const res = await get(quizIds[0], studentAId, studentBToken).expect(403)
      expect(res.body.errors[0].message).toEqual(
        'You do not have permission to view this result'
      )
    })

    it('returns the full result by default or if format=full', async () => {
      for (const format of [undefined, 'full']) {
        const res = await get(quizIds[0], studentAId, token, format).expect(200)
        expect(res.body).toHaveProperty('answers')
        expect(res.body).toHaveProperty('score')
      }
    })

    it('returns a listing if format=listing', async () => {
      const res = await get(quizIds[0], studentAId, token, 'listing').expect(
        200
      )
      expect(res.body).not.toHaveProperty('answers')
      expect(res.body).toHaveProperty('score')
    })

    it('leaves out answers and score for the submitter if the quiz results are not published', async () => {
      // quizIds[1] has publishResults set to false
      for (const format of ['full', 'listing']) {
        const res = await get(quizIds[1], studentBId, studentBToken, format)
        expect(res.status).toEqual(200)
        expect(res.body).not.toHaveProperty('answers')
        expect(res.body).not.toHaveProperty('score')
      }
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
      expect(result).toHaveProperty('createdAt')
      expect(result).not.toHaveProperty('date')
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

  describe('POST /results', () => {
    it('does not exist in v3', async () => {
      const authRes = await request(app)
        .post('/api/v3/users/auth')
        .send({ username: studentB.username, password: 'password' })
      const quizId = teacherAQuizzes[0]._id!.toString()

      await request(app)
        .post(`/api/v3/results?quiz=${quizId}`)
        .set('x-auth-token', authRes.body.token)
        .send({ answers: [{ type: 'MultipleChoice', choice: 0 }] })
        .expect(404)
    })
  })

  describe('POST /quizzes/:id/results', () => {
    const username = studentB.username
    const password = 'password'
    let token = ''

    const post = (quizId: string, token?: string) =>
      request(app)
        .post(`/api/v3/quizzes/${quizId}/results`)
        .set('x-auth-token', token ?? '')

    beforeAll(async () => {
      let res = await request(app)
        .post('/api/v3/users/auth')
        .send({ username, password })

      ;({ token } = res.body)
    })

    it('if no auth token in request returns status 401', async () => {
      await post('abc').send().expect(401)
    })

    it("if the quiz doesn't exist returns status 404", async () => {
      const res = await post(new ObjectId().toString(), token)
        .send({ answers: [{ type: 'MultipleChoice', choice: 0 }] })
        .expect(404)
      expect(res.body.errors[0].message).toEqual('Quiz could not be found')
    })

    it('if the quiz id is not a valid id returns status 404', async () => {
      const res = await post('abc', token)
        .send({ answers: [{ type: 'MultipleChoice', choice: 0 }] })
        .expect(404)
      expect(res.body.errors[0].message).toEqual('Resource could not be found')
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
