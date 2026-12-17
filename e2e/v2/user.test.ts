import request from 'supertest'

import jwt from 'jsonwebtoken'
import express from 'express'
import mongo, { ObjectId } from 'mongodb'

import bootstrap from 'bootstrap-app'

import User from 'persistence/users/user-model'

import {
  teacherA,
  studentA,
  clearTestData,
  loadTestData,
  studentB,
  users,
  results,
  teacherAQuizzes,
} from '../data'
import Quiz from 'persistence/quizzes/quiz-model'
import Result from 'persistence/results/result-model'

/** Ids of the test results submitted by `user`, oldest first. */
const resultIdsFor = (user: { _id?: ObjectId }) =>
  results
    .filter((result) => result.user.equals(user._id!))
    .map((result) => result._id!.toHexString())

describe('/api/v2/users', () => {
  let dbClient: mongo.MongoClient
  let app: express.Express

  let db: mongo.Db
  let usersCol: mongo.Collection<User>
  let quizCol: mongo.Collection<Quiz>
  let resultCol: mongo.Collection<Result>

  beforeAll(async () => {
    ;({ client: dbClient, app: app } = await bootstrap())
    db = await dbClient.db()
    await loadTestData(db)
    usersCol = db.collection('users')
    quizCol = db.collection('quizzes')
    resultCol = db.collection('results')
  })

  afterAll(async () => {
    await clearTestData(db)
    await dbClient.close()
  })

  describe('POST /', () => {
    afterEach(async () => {
      await usersCol.deleteOne({ username: 'testuser' })
    })

    it('with valid user registration returns status 200 and a jwt token', async () => {
      const username = 'testuser'
      const res = await request(app)
        .post('/api/v2/users/')
        .send({
          username,
          password: 'password',
          email: 'testuseremail@email.com',
          role: 'student',
        })
        .expect(200)
        .expect('Content-Type', /json/)
      expect(res.body).toHaveProperty('token')
      const decodedToken: any = jwt.decode(res.body.token)
      const user = await usersCol.findOne({ username })
      // @ts-ignore
      expect(decodedToken.id).toEqual(`${user._id}`)
    })

    it('if username is already in use returns status 409 and errors', async () => {
      const username = teacherA.username
      const res = await request(app)
        .post('/api/v2/users/')
        .send({
          username,
          password: 'password',
          email: 'testuseremail@email.com',
          role: 'student',
        })
        .expect('Content-Type', /json/)
        .expect(409)

      expect(res.body).toHaveProperty('errors')
      expect(res.body.errors[0].field).toEqual('username')
    })

    it('if email is already in use returns status 409 and errors', async () => {
      const username = 'testuser'
      const res = await request(app)
        .post('/api/v2/users/')
        .send({
          username,
          password: 'password',
          email: teacherA.email,
          role: 'student',
        })
        .expect('Content-Type', /json/)
        .expect(409)

      expect(res.body).toHaveProperty('errors')
      expect(res.body.errors[0].field).toEqual('email')
    })

    it('if username is < 5 chars returns status 400 and errors', async () => {
      const username = 'a'.repeat(4)
      const res = await request(app)
        .post('/api/v2/users/')
        .send({
          username,
          password: 'password',
          email: 'testuseremail@email.com',
          role: 'student',
        })
        .expect('Content-Type', /json/)
        .expect(400)

      expect(res.body).toHaveProperty('errors')
      expect(res.body.errors[0].field).toEqual('username')
      expect(await usersCol.findOne({ username })).toBeNull()
    })

    it('if username is > 12 chars returns status 400 and errors', async () => {
      const username = 'a'.repeat(13)
      const res = await request(app)
        .post('/api/v2/users/')
        .send({
          username,
          password: 'password',
          email: 'testuseremail@email.com',
          role: 'student',
        })
        .expect('Content-Type', /json/)
        .expect(400)

      expect(res.body).toHaveProperty('errors')
      expect(res.body.errors[0].field).toEqual('username')
      expect(await usersCol.findOne({ username })).toBeNull()
    })

    it('if password is < 7 chars returns status 400 and errors', async () => {
      const username = 'testuser'
      const password = 'a'.repeat(6)
      const res = await request(app)
        .post('/api/v2/users/')
        .send({
          username,
          password,
          email: 'testuseremail@email.com',
          role: 'student',
        })
        .expect('Content-Type', /json/)
        .expect(400)

      expect(res.body).toHaveProperty('errors')
      expect(res.body.errors[0].field).toEqual('password')
      expect(await usersCol.findOne({ username })).toBeNull()
    })

    it('if password is > 20 chars returns status 400 and errors', async () => {
      const username = 'testuser'
      const password = 'a'.repeat(21)
      const res = await request(app)
        .post('/api/v2/users/')
        .send({
          username,
          password,
          email: 'testuseremail@email.com',
          role: 'student',
        })
        .expect('Content-Type', /json/)
        .expect(400)

      expect(res.body).toHaveProperty('errors')
      expect(res.body.errors[0].field).toEqual('password')
      expect(await usersCol.findOne({ username })).toBeNull()
    })

    it('if email is invalid returns status 400 and errors', async () => {
      const username = 'testuser'

      const res = await request(app)
        .post('/api/v2/users/')
        .send({
          username,
          password: 'password',
          email: 'testuseremail', // no @email.com
          role: 'student',
        })
        .expect('Content-Type', /json/)
        .expect(400)

      expect(res.body).toHaveProperty('errors')
      expect(res.body.errors[0].field).toEqual('email')
      expect(await usersCol.findOne({ username })).toBeNull()
    })

    it.each([undefined, 'admin', ['student']])(
      'if role is %p returns status 400 and errors',
      async (role) => {
        const username = 'testuser'
        const res = await request(app)
          .post('/api/v2/users/')
          .send({
            username,
            password: 'password',
            email: 'testuseremail@email.com',
            role,
          })
          .expect(400)

        expect(res.body.errors).toHaveLength(1)
        expect(res.body.errors[0].field).toEqual('role')
        expect(await usersCol.findOne({ username })).toBeNull()
      }
    )
  })

  describe('POST /auth', () => {
    const username = teacherA.username
    const password = 'password'

    it('with correct info returns status 200 and a jwt token', async () => {
      const res = await request(app)
        .post('/api/v2/users/auth')
        .send({
          username,
          password,
        })
        .expect('Content-Type', /json/)
        .expect(200)

      expect(res.body).toHaveProperty('token')
      const decodedToken: any = jwt.decode(res.body.token)
      const user = await usersCol.findOne({ username })
      // @ts-ignore
      expect(decodedToken.id).toEqual(`${user._id}`)
    })

    it('if username does not exist returns status 400 and errors', async () => {
      const res = await request(app)
        .post('/api/v2/users/auth')
        .send({
          username: username + 'abcdef',
          password,
        })
        .expect('Content-Type', /json/)
        .expect(400)

      expect(res.body).toHaveProperty('errors')
      expect(res.body.errors[0].field).toEqual('username')
    })

    it('if username is not a string returns status 400 and errors', async () => {
      const res = await request(app)
        .post('/api/v2/users/auth')
        .send({ username: [username], password })
        .expect(400)

      expect(res.body.errors).toHaveLength(1)
      expect(res.body.errors[0].field).toEqual('username')
    })

    it('if password is invalid returns status 400 and errors', async () => {
      const res = await request(app)
        .post('/api/v2/users/auth')
        .send({
          username,
          password: password + 'abcdef',
        })
        .expect('Content-Type', /json/)
        .expect(400)

      // v2 sends the error as the service made it, without a value
      expect(res.body.errors).toEqual([
        { field: 'password', message: 'Invalid credentials.' },
      ])
    })
  })

  describe('GET /me', () => {
    const username = teacherA.username
    const password = 'password'
    let token = ''
    let user: User

    beforeAll(async () => {
      let res = await request(app)
        .post('/api/v2/users/auth')
        .send({ username, password })
      ;({ token } = res.body)
      user = (await usersCol.findOne({ username }))!
    })

    describe('/', () => {
      it('if no auth token in request returns status 401', async () => {
        await request(app).get('/api/v2/users/me').expect(401)
      })

      it('returns status 200 and user data if token is present', async () => {
        const res = await request(app)
          .get('/api/v2/users/me')
          .set('x-auth-token', token)
          .expect(200)
        expect(res.body.username).toEqual(username)
        expect(res.body._id).toEqual(user._id!.toHexString())
        expect(res.body).not.toHaveProperty('id')
        expect(res.body).toHaveProperty('date')
        expect(res.body).not.toHaveProperty('createdAt')
      })

      it("includes the ids of the user's quizzes and results", async () => {
        const res = await request(app)
          .get('/api/v2/users/me')
          .set('x-auth-token', token)
          .expect(200)
        expect(res.body.quizzes).toEqual(
          teacherAQuizzes.map((quiz) => quiz._id!.toHexString())
        )
        expect(res.body.results).toEqual(resultIdsFor(users.teacherA))
        expect(res.body).not.toHaveProperty('password')
      })

      it('for a student, includes the ids of their results', async () => {
        const authRes = await request(app)
          .post('/api/v2/users/auth')
          .send({ username: studentB.username, password })
        const res = await request(app)
          .get('/api/v2/users/me')
          .set('x-auth-token', authRes.body.token)
          .expect(200)
        expect(res.body.quizzes).toEqual([])
        expect(res.body.results).toEqual(resultIdsFor(users.studentB))
        expect(res.body.results).toHaveLength(1)
      })
    })

    describe('/quizzes', () => {
      const get = (token?: string, format?: string) => {
        const url =
          '/api/v2/users/me/quizzes' +
          (format != null ? `?format=${format}` : '')
        return request(app)
          .get(url)
          .set('x-auth-token', token ?? '')
      }

      it('if no auth token in request returns status 401', async () => {
        await get().expect(401)
      })

      it('if format query is invalid returns status 400', async () => {
        const res = await get(token, 'invalid').expect(400)
        expect(res.body).toHaveProperty('errors')
        expect(res.body.errors[0].field).toEqual('format')
      })

      it('by default or if format=full returns status 200 and full quizzes', async () => {
        // @ts-ignore
        const expectQuizIsFull = (quiz) => {
          expect(quiz).toHaveProperty('_id')
          expect(quiz).not.toHaveProperty('id')
          expect(quiz).toHaveProperty('date')
          expect(quiz).not.toHaveProperty('createdAt')
          expect(quiz).toHaveProperty('allowedUsers')
          expect(quiz).toHaveProperty('results')
          expect(quiz).toHaveProperty('questions')
        }

        let res = await get(token).expect(200)
        expect(res.body).toHaveLength(teacherAQuizzes.length)
        res.body.forEach(expectQuizIsFull)

        res = await get(token, 'full').expect(200)
        expect(res.body).toHaveLength(teacherAQuizzes.length)
        res.body.forEach(expectQuizIsFull)
      })

      it('if format=listing returns status 200 and listings', async () => {
        // @ts-ignore
        const expectQuizIsListing = (quiz) => {
          expect(quiz).toHaveProperty('_id')
          expect(quiz).not.toHaveProperty('id')
          expect(quiz).toHaveProperty('date')
          expect(quiz).not.toHaveProperty('createdAt')
          expect(quiz).toHaveProperty('resultsCount')
          expect(quiz).toHaveProperty('questionCount')
          expect(quiz).not.toHaveProperty('allowedUsers')
          expect(quiz).not.toHaveProperty('results')
          expect(quiz).not.toHaveProperty('questions')
        }

        const res = await get(token, 'listing').expect(200)
        expect(res.body).toHaveLength(teacherAQuizzes.length)
        res.body.forEach(expectQuizIsListing)
      })
    })

    describe('/results', () => {
      const username = studentA.username
      const password = 'password'
      let token = ''

      beforeAll(async () => {
        let res = await request(app)
          .post('/api/v2/users/auth')
          .send({ username, password })
        ;({ token } = res.body)
      })

      const get = (token?: string, format?: string) => {
        const url =
          '/api/v2/users/me/results' +
          (format != null ? `?format=${format}` : '')
        return request(app)
          .get(url)
          .set('x-auth-token', token ?? '')
      }

      it('if no auth token in request returns status 401', async () => {
        await get().expect(401)
      })

      it('if format query is invalid returns status 400', async () => {
        const res = await get(token, 'invalid').expect(400)
        expect(res.body).toHaveProperty('errors')
        expect(res.body.errors[0].field).toEqual('format')
      })

      it('by default or if format=full returns status 200 and full results', async () => {
        // @ts-ignore
        const expectFullResult = (result) => {
          expect(result).toHaveProperty('_id')
          expect(result).not.toHaveProperty('id')
          expect(result).toHaveProperty('date')
          expect(result).not.toHaveProperty('createdAt')
          expect(result).toHaveProperty('answers')
          expect(result).toHaveProperty('score')
        }

        let res = await get(token).expect(200)
        expect(res.body).toHaveLength(resultIdsFor(users.studentB).length)
        res.body.forEach(expectFullResult)

        res = await get(token, 'full').expect(200)
        expect(res.body).toHaveLength(resultIdsFor(users.studentB).length)
        res.body.forEach(expectFullResult)
      })

      it('returns status 200 and results without answers or score for full format when quiz results are not published', async () => {
        // Get the token for studentB who has a graded quiz result where publishResults is false
        let authRes = await request(app)
          .post('/api/v2/users/auth')
          .send({ username: studentB.username, password })
        let { token: testToken } = authRes.body

        // @ts-ignore
        const expectFullResult = (result) => {
          expect(result).toHaveProperty('_id')
          expect(result).not.toHaveProperty('id')
          expect(result).toHaveProperty('date')
          expect(result).not.toHaveProperty('createdAt')
          expect(result).not.toHaveProperty('answers')
          expect(result).not.toHaveProperty('score')
        }

        let res = await get(testToken).expect(200)
        expect(res.body).toHaveLength(resultIdsFor(users.studentB).length)
        res.body.forEach(expectFullResult)

        res = await get(testToken, 'full').expect(200)
        expect(res.body).toHaveLength(resultIdsFor(users.studentB).length)
        res.body.forEach(expectFullResult)
      })

      it('if format=listing returns status 200 and listings', async () => {
        // @ts-ignore
        const expectResultListing = (result) => {
          expect(result).toHaveProperty('_id')
          expect(result).not.toHaveProperty('id')
          expect(result).toHaveProperty('date')
          expect(result).not.toHaveProperty('createdAt')
          expect(result).not.toHaveProperty('answers')
          expect(result).toHaveProperty('score')
        }

        const res = await get(token, 'listing').expect(200)
        expect(res.body).toHaveLength(resultIdsFor(users.studentA).length)
        res.body.forEach(expectResultListing)
      })

      it('returns status 200 and listings with no score when quiz results are not published', async () => {
        // Get the token for a different user that doesn't own the quiz
        let authRes = await request(app)
          .post('/api/v2/users/auth')
          .send({ username: studentB.username, password })
        let { token: testToken } = authRes.body

        // @ts-ignore
        const expectResultListing = (result) => {
          expect(result).toHaveProperty('_id')
          expect(result).not.toHaveProperty('id')
          expect(result).toHaveProperty('date')
          expect(result).not.toHaveProperty('createdAt')
          expect(result).not.toHaveProperty('answers')
          expect(result).not.toHaveProperty('score')
        }

        const res = await get(testToken, 'listing').expect(200)
        expect(res.body).toHaveLength(resultIdsFor(users.studentB).length)
        res.body.forEach(expectResultListing)
      })
    })
  })

  describe('GET /:id', () => {
    let token = ''

    beforeAll(async () => {
      const res = await request(app)
        .post('/api/v2/users/auth')
        .send({ username: studentA.username, password: 'password' })
      ;({ token } = res.body)
    })

    const get = (id: string, token?: string) =>
      request(app)
        .get(`/api/v2/users/${id}`)
        .set('x-auth-token', token ?? '')

    it('if no auth token in request returns status 401', async () => {
      await get(users.teacherA._id!.toHexString()).expect(401)
    })

    it('returns public user data with the ids of their quizzes', async () => {
      const res = await get(users.teacherA._id!.toHexString(), token).expect(
        200
      )
      expect(res.body).toMatchObject({
        _id: users.teacherA._id!.toHexString(),
        username: teacherA.username,
        quizzes: teacherAQuizzes.map((quiz) => quiz._id!.toHexString()),
      })
      expect(res.body).not.toHaveProperty('email')
      expect(res.body).not.toHaveProperty('results')
      expect(res.body).not.toHaveProperty('password')
    })

    it('if user does not exist returns status 404', async () => {
      await get(new ObjectId().toHexString(), token).expect(404)
    })
  })

  describe('PUT /me', () => {
    const username = studentA.username
    const password = 'password'
    let token = ''

    beforeAll(async () => {
      let res = await request(app)
        .post('/api/v2/users/auth')
        .send({ username, password })
      ;({ token } = res.body)
    })

    describe('/password', () => {
      const get = (token?: string) => {
        const url = '/api/v2/users/me/password'
        return request(app)
          .put(url)
          .set('x-auth-token', token ?? '')
      }

      it('if no auth token in request returns status 401', async () => {
        await get().expect(401)
      })

      it('if password is < 7 chars returns status 400 and errors', async () => {
        const password = 'a'.repeat(6)
        const res = await get(token).send({ password }).expect(400)

        expect(res.body).toHaveProperty('errors')
        expect(res.body.errors[0].field).toEqual('password')
      })

      it('if password is > 20 chars returns status 400 and errors', async () => {
        const password = 'a'.repeat(21)
        const res = await get(token).send({ password }).expect(400)

        expect(res.body).toHaveProperty('errors')
        expect(res.body.errors[0].field).toEqual('password')
      })

      it('if password is valid returns status 204', async () => {
        await get(token).send({ password: 'password' }).expect(204)
      })
    })

    describe('/email', () => {
      const get = (token?: string) => {
        const url = '/api/v2/users/me/email'
        return request(app)
          .put(url)
          .set('x-auth-token', token ?? '')
      }

      it('if no auth token in request returns status 401', async () => {
        await get().expect(401)
      })

      it('if email is invalid returns status 400 and errors', async () => {
        const res = await get(token).send({ email: 'testemail' }).expect(400)
        expect(res.body).toHaveProperty('errors')
        expect(res.body.errors[0].field).toEqual('email')
      })

      it('if email is already taken returns status 409 and errors', async () => {
        const res = await get(token).send({ email: teacherA.email }).expect(409)
        expect(res.body).toHaveProperty('errors')
        expect(res.body.errors[0].field).toEqual('email')
      })

      it('if email is valid and not taken returns status 204', async () => {
        await get(token).send({ email: 'testemail@email.com' }).expect(204)
      })
    })
  })

  describe('DELETE /me', () => {
    const username = studentA.username
    const password = 'password'
    let user: User
    let token = ''

    beforeAll(async () => {
      let res = await request(app)
        .post('/api/v2/users/auth')
        .send({ username, password })
      ;({ token } = res.body)
      user = (await usersCol.findOne({ username }))!
    })

    it('removes the student user, their quizzes, and their results', async () => {
      await request(app)
        .delete('/api/v2/users/me')
        .set('x-auth-token', token)
        .expect(204)
      expect(await usersCol.findOne({ username })).toBeNull()
      expect(await quizCol.find({ user: user._id }).toArray()).toHaveLength(0)
      expect(await resultCol.find({ user: user._id }).toArray()).toHaveLength(0)
    })
  })
})
