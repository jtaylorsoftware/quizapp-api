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
  teacherB,
  teacherAQuizzes,
  users,
} from '../data'
import Quiz from 'persistence/quizzes/quiz-model'
import Result from 'persistence/results/result-model'

describe('/api/v3/users', () => {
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
        .post('/api/v3/users/')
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
      const user = (await usersCol.findOne({ username }))!
      expect(decodedToken.id).toEqual(`${user._id}`)
    })

    it('if username is already in use returns status 409 and errors', async () => {
      const username = teacherA.username
      const res = await request(app)
        .post('/api/v3/users/')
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
        .post('/api/v3/users/')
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
        .post('/api/v3/users/')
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
        .post('/api/v3/users/')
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
        .post('/api/v3/users/')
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

    it('if password is > 64 bytes returns status 400 and errors', async () => {
      const username = 'testuser'
      // 33 two-byte characters
      const password = 'é'.repeat(33)
      const res = await request(app)
        .post('/api/v3/users/')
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

    it('if password is 64 bytes creates a user who can sign in with it', async () => {
      const username = 'longpassword'
      const password = 'a'.repeat(64)
      await request(app)
        .post('/api/v3/users/')
        .send({
          username,
          password,
          email: 'longpw@email.com',
          role: 'student',
        })
        .expect(200)
      await request(app)
        .post('/api/v3/users/auth')
        .send({ username, password })
        .expect(200)
      await usersCol.deleteOne({ username })
    })

    it('if email is invalid returns status 400 and errors', async () => {
      const username = 'testuser'

      const res = await request(app)
        .post('/api/v3/users/')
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
          .post('/api/v3/users/')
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
        .post('/api/v3/users/auth')
        .send({
          username,
          password,
        })
        .expect('Content-Type', /json/)
        .expect(200)

      expect(res.body).toHaveProperty('token')
      const decodedToken: any = jwt.decode(res.body.token)
      const user = (await usersCol.findOne({ username }))!
      expect(decodedToken.id).toEqual(`${user._id}`)
    })

    it('if username does not exist returns status 401 and a generic error', async () => {
      const res = await request(app)
        .post('/api/v3/users/auth')
        .send({
          username: username + 'abcdef',
          password,
        })
        .expect('Content-Type', /json/)
        .expect(401)

      expect(res.body.errors).toEqual([
        { field: null, message: 'Invalid username or password.', value: null },
      ])
    })

    it('if username is not a string returns status 400 and errors', async () => {
      const res = await request(app)
        .post('/api/v3/users/auth')
        .send({ username: [username], password })
        .expect(400)

      expect(res.body.errors).toHaveLength(1)
      expect(res.body.errors[0].field).toEqual('username')
    })

    it('if password is invalid returns status 401 and the same generic error', async () => {
      const res = await request(app)
        .post('/api/v3/users/auth')
        .send({
          username,
          password: password + 'abcdef',
        })
        .expect('Content-Type', /json/)
        .expect(401)

      expect(res.body.errors).toEqual([
        { field: null, message: 'Invalid username or password.', value: null },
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
        .post('/api/v3/users/auth')
        .send({ username, password })
      ;({ token } = res.body)
      user = (await usersCol.findOne({ username }))!
    })

    describe('/', () => {
      it('if no auth token in request returns status 401', async () => {
        await request(app).get('/api/v3/users/me').expect(401)
      })

      it('returns status 200 and user data if token is present', async () => {
        const res = await request(app)
          .get('/api/v3/users/me')
          .set('x-auth-token', token)
          .expect(200)
        expect(res.body.username).toEqual(username)
        expect(res.body.id).toEqual(user._id!.toHexString())
        expect(res.body.createdAt).toEqual(user.createdAt.toISOString())
        expect(res.body).not.toHaveProperty('_id')
        expect(res.body).toHaveProperty('createdAt')
        expect(res.body).not.toHaveProperty('date')
      })
    })

    describe('/quizzes', () => {
      const get = (token?: string, format?: string) => {
        const url =
          '/api/v3/users/me/quizzes' +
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
        const expectQuizIsFull = (quiz: Quiz) => {
          expect(quiz).toHaveProperty('id')
          expect(quiz).not.toHaveProperty('_id')
          expect(quiz).toHaveProperty('createdAt')
          expect(quiz).not.toHaveProperty('date')
          expect(quiz).toHaveProperty('allowedUsers')
          expect(quiz).toHaveProperty('questions')
        }

        let res = await get(token).expect(200)
        expect(res.body.items).toHaveLength(teacherAQuizzes.length)
        res.body.items.forEach(expectQuizIsFull)

        res = await get(token, 'full').expect(200)
        expect(res.body.items).toHaveLength(teacherAQuizzes.length)
        res.body.items.forEach(expectQuizIsFull)
      })

      it('if format=listing returns status 200 and listings', async () => {
        const expectQuizIsListing = (quiz: Quiz) => {
          expect(quiz).toHaveProperty('id')
          expect(quiz).not.toHaveProperty('_id')
          expect(quiz).toHaveProperty('createdAt')
          expect(quiz).not.toHaveProperty('date')
          expect(quiz).toHaveProperty('questionCount')
          expect(quiz).not.toHaveProperty('allowedUsers')
          expect(quiz).not.toHaveProperty('questions')
        }

        const res = await get(token, 'listing').expect(200)
        expect(res.body.items).toHaveLength(teacherAQuizzes.length)
        res.body.items.forEach(expectQuizIsListing)
      })

      it('returns the requested page with paging info', async () => {
        const getPage = (page: number) =>
          request(app)
            .get(`/api/v3/users/me/quizzes?format=listing&limit=1&page=${page}`)
            .set('x-auth-token', token)
            .expect(200)

        const first = await getPage(1)
        expect(first.body).toMatchObject({
          total: teacherAQuizzes.length,
          page: 1,
          limit: 1,
        })
        expect(first.body.items).toHaveLength(1)

        const second = await getPage(2)
        expect(second.body.items).toHaveLength(1)
        expect(second.body.items[0].id).not.toEqual(first.body.items[0].id)

        const pastEnd = await getPage(teacherAQuizzes.length + 1)
        expect(pastEnd.body.items).toHaveLength(0)
      })

      it.each([
        ['page', 'page=0'],
        ['page', 'page=abc'],
        ['limit', 'limit=0'],
        ['limit', 'limit=101'],
      ])(
        'if %s query is invalid (%s) returns status 400',
        async (field, qs) => {
          const res = await request(app)
            .get(`/api/v3/users/me/quizzes?${qs}`)
            .set('x-auth-token', token)
            .expect(400)
          expect(res.body.errors[0].field).toEqual(field)
        }
      )
    })

    describe('/results', () => {
      const username = studentA.username
      const password = 'password'
      let token = ''

      beforeAll(async () => {
        let res = await request(app)
          .post('/api/v3/users/auth')
          .send({ username, password })
        ;({ token } = res.body)
      })

      const get = (token?: string, format?: string) => {
        const url =
          '/api/v3/users/me/results' +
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
        const expectFullResult = (result: Result) => {
          expect(result).toHaveProperty('id')
          expect(result).not.toHaveProperty('_id')
          expect(result).toHaveProperty('createdAt')
          expect(result).not.toHaveProperty('date')
          expect(result).toHaveProperty('answers')
          expect(result).toHaveProperty('score')
        }

        let res = await get(token).expect(200)
        expect(res.body.items).toHaveLength(1)
        res.body.items.forEach(expectFullResult)

        res = await get(token, 'full').expect(200)
        expect(res.body.items).toHaveLength(1)
        res.body.items.forEach(expectFullResult)
      })

      it('returns status 200 and results without answers or score for full format when quiz results are not published', async () => {
        // Get the token for studentB who has a graded quiz result where publishResults is false
        let authRes = await request(app)
          .post('/api/v3/users/auth')
          .send({ username: studentB.username, password })
        let { token: testToken } = authRes.body

        const expectFullResult = (result: Result) => {
          expect(result).toHaveProperty('id')
          expect(result).not.toHaveProperty('_id')
          expect(result).toHaveProperty('createdAt')
          expect(result).not.toHaveProperty('date')
          expect(result).not.toHaveProperty('score')
        }

        let res = await get(testToken).expect(200)
        expect(res.body.items).toHaveLength(1)
        res.body.items.forEach(expectFullResult)

        res = await get(testToken, 'full').expect(200)
        expect(res.body.items).toHaveLength(1)
        res.body.items.forEach(expectFullResult)
      })

      it('if format=listing returns status 200 and listings', async () => {
        const expectResultListing = (result: Result) => {
          expect(result).toHaveProperty('id')
          expect(result).not.toHaveProperty('_id')
          expect(result).toHaveProperty('createdAt')
          expect(result).not.toHaveProperty('date')
          expect(result).not.toHaveProperty('answers')
          expect(result).toHaveProperty('score')
        }

        const res = await get(token, 'listing').expect(200)
        expect(res.body.items).toHaveLength(1)
        res.body.items.forEach(expectResultListing)
      })

      it('returns status 200 and listings with no score when quiz results are not published', async () => {
        // Get the token for a different user that doesn't own the quiz
        let authRes = await request(app)
          .post('/api/v3/users/auth')
          .send({ username: studentB.username, password })
        let { token: testToken } = authRes.body

        const expectResultListing = (result: Result) => {
          expect(result).toHaveProperty('id')
          expect(result).not.toHaveProperty('_id')
          expect(result).toHaveProperty('createdAt')
          expect(result).not.toHaveProperty('date')
          expect(result).not.toHaveProperty('answers')
          expect(result).not.toHaveProperty('score')
        }

        const res = await get(testToken, 'listing').expect(200)
        expect(res.body.items).toHaveLength(1)
        res.body.items.forEach(expectResultListing)
      })
    })
  })

  describe('GET /:id', () => {
    let token = ''

    beforeAll(async () => {
      const res = await request(app)
        .post('/api/v3/users/auth')
        .send({ username: studentA.username, password: 'password' })
      ;({ token } = res.body)
    })

    const get = (id: string, auth = true) =>
      request(app)
        .get(`/api/v3/users/${id}`)
        .set('x-auth-token', auth ? token : '')

    it('if no auth token in request returns status 401', async () => {
      await get(users.teacherA._id!.toHexString(), false).expect(401)
    })

    it('returns public user data', async () => {
      const res = await get(users.teacherA._id!.toHexString()).expect(200)
      expect(res.body).toMatchObject({
        id: users.teacherA._id!.toHexString(),
        username: teacherA.username,
      })
      expect(res.body).not.toHaveProperty('email')
      expect(res.body).not.toHaveProperty('password')
    })

    it('if user does not exist returns status 404 and a not found error', async () => {
      const res = await get(new ObjectId().toHexString()).expect(404)
      expect(res.body.errors).toEqual([
        { field: null, message: 'User could not be found', value: null },
      ])
    })

    it('if the id is invalid returns status 404 and a not found error', async () => {
      const res = await get('not-an-id').expect(404)
      expect(res.body.errors).toEqual([
        { field: null, message: 'Resource could not be found', value: null },
      ])
    })
  })

  describe('GET /:id/results', () => {
    const password = 'password'
    const login = async (username: string) => {
      const res = await request(app)
        .post('/api/v3/users/auth')
        .send({ username, password })
      return res.body.token as string
    }

    let teacherAToken = ''
    let teacherBToken = ''
    let studentAToken = ''

    beforeAll(async () => {
      ;[teacherAToken, teacherBToken, studentAToken] = await Promise.all([
        login(teacherA.username),
        login(teacherB.username),
        login(studentA.username),
      ])
    })

    const get = (userId: string, token?: string, query = '', version = 3) =>
      request(app)
        .get(`/api/v${version}/users/${userId}/results${query}`)
        .set('x-auth-token', token ?? '')

    // studentB's only result is for teacherA's quiz that doesn't publish results
    const studentBId = users.studentB._id!.toHexString()

    it('if no auth token in request returns status 401', async () => {
      await get(studentBId).expect(401)
    })

    it('if the request user is a student returns status 403', async () => {
      await get(studentBId, studentAToken).expect(403)
    })

    it('if the id is invalid returns status 404 and a not found error', async () => {
      const res = await get('not-an-id', teacherAToken).expect(404)
      expect(res.body.errors).toEqual([
        { field: null, message: 'Resource could not be found', value: null },
      ])
    })

    it('if the format or paging query is invalid returns status 400', async () => {
      let res = await get(studentBId, teacherAToken, '?format=invalid').expect(
        400
      )
      expect(res.body.errors[0].field).toEqual('format')

      res = await get(studentBId, teacherAToken, '?limit=0').expect(400)
      expect(res.body.errors[0].field).toEqual('limit')
    })

    it("returns status 200 and the user's results for the teacher's quizzes with scores, even when results aren't published", async () => {
      let res = await get(studentBId, teacherAToken).expect(200)
      expect(res.body).toMatchObject({ total: 1, page: 1 })
      expect(res.body.items).toHaveLength(1)
      expect(res.body.items[0]).toMatchObject({
        user: studentBId,
        quizOwner: users.teacherA._id!.toHexString(),
        score: 1,
      })
      expect(res.body.items[0]).toHaveProperty('answers')
      expect(res.body.items[0]).not.toHaveProperty('_id')
      expect(res.body.items[0]).toHaveProperty('createdAt')
      expect(res.body.items[0]).not.toHaveProperty('date')

      res = await get(studentBId, teacherAToken, '?format=listing').expect(200)
      expect(res.body.items).toHaveLength(1)
      expect(res.body.items[0]).toHaveProperty('score', 1)
      expect(res.body.items[0]).not.toHaveProperty('answers')
    })

    it("returns status 200 and an empty page when the user has no results for the teacher's quizzes", async () => {
      const res = await get(studentBId, teacherBToken).expect(200)
      expect(res.body).toMatchObject({ items: [], total: 0 })
    })

    it('is not available in v2', async () => {
      await get(studentBId, teacherAToken, '', 2).expect(404)
    })
  })

  describe('PUT /me', () => {
    const username = studentA.username
    const password = 'password'
    let token = ''

    beforeAll(async () => {
      let res = await request(app)
        .post('/api/v3/users/auth')
        .send({ username, password })
      ;({ token } = res.body)
    })

    describe('/password', () => {
      const get = (token?: string) => {
        const url = '/api/v3/users/me/password'
        return request(app)
          .put(url)
          .set('x-auth-token', token ?? '')
      }

      it('if no auth token in request returns status 401', async () => {
        await get().expect(401)
      })

      const signIn = (password: string) =>
        request(app).post('/api/v3/users/auth').send({ username, password })

      it('if password is < 7 chars returns status 400 and errors', async () => {
        const res = await get(token)
          .send({ password: 'a'.repeat(6), currentPassword: password })
          .expect(400)

        expect(res.body).toHaveProperty('errors')
        expect(res.body.errors[0].field).toEqual('password')
      })

      it('if password is > 64 bytes returns status 400 and errors', async () => {
        const res = await get(token)
          .send({ password: 'a'.repeat(65), currentPassword: password })
          .expect(400)

        expect(res.body).toHaveProperty('errors')
        expect(res.body.errors[0].field).toEqual('password')
      })

      it('if the current password is missing returns status 400 and errors', async () => {
        const res = await get(token)
          .send({ password: 'newpassword' })
          .expect(400)

        expect(res.body.errors).toEqual([
          {
            field: 'currentPassword',
            message: 'Please enter your current password.',
            value: null,
          },
        ])
      })

      it('if the current password is wrong returns status 403 and errors and keeps the password', async () => {
        const res = await get(token)
          .send({ password: 'newpassword', currentPassword: 'wrongpassword' })
          .expect(403)

        expect(res.body.errors).toEqual([
          {
            field: 'currentPassword',
            message: 'Current password is incorrect.',
            value: null,
          },
        ])
        await signIn(password).expect(200)
      })

      it('if password is valid returns status 204 and changes the password', async () => {
        await get(token)
          .send({ password: 'newpassword', currentPassword: password })
          .expect(204)
        await signIn('newpassword').expect(200)

        // Change it back for the other tests
        await get(token)
          .send({ password, currentPassword: 'newpassword' })
          .expect(204)
      })
    })

    describe('/email', () => {
      const get = (token?: string) => {
        const url = '/api/v3/users/me/email'
        return request(app)
          .put(url)
          .set('x-auth-token', token ?? '')
      }

      it('if no auth token in request returns status 401', async () => {
        await get().expect(401)
      })

      it('if email is invalid returns status 400 and errors', async () => {
        const res = await get(token)
          .send({ email: 'testemail', currentPassword: password })
          .expect(400)
        expect(res.body).toHaveProperty('errors')
        expect(res.body.errors[0].field).toEqual('email')
      })

      it('if the current password is missing returns status 400 and errors', async () => {
        const res = await get(token)
          .send({ email: 'testemail@email.com' })
          .expect(400)
        expect(res.body.errors).toHaveLength(1)
        expect(res.body.errors[0].field).toEqual('currentPassword')
      })

      it('if the current password is wrong returns status 403 and errors and keeps the email', async () => {
        const res = await get(token)
          .send({
            email: 'testemail@email.com',
            currentPassword: 'wrongpassword',
          })
          .expect(403)
        expect(res.body.errors).toEqual([
          {
            field: 'currentPassword',
            message: 'Current password is incorrect.',
            value: null,
          },
        ])
        const user = await usersCol.findOne({ username })
        expect(user!.email).toEqual(studentA.email)
      })

      it('if email is already taken returns status 409 and errors', async () => {
        const res = await get(token)
          .send({ email: teacherA.email, currentPassword: password })
          .expect(409)
        expect(res.body).toHaveProperty('errors')
        expect(res.body.errors[0].field).toEqual('email')
      })

      it('if email is valid and not taken returns status 204', async () => {
        await get(token)
          .send({ email: 'testemail@email.com', currentPassword: password })
          .expect(204)
        const user = await usersCol.findOne({ username })
        expect(user!.email).toEqual('testemail@email.com')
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
        .post('/api/v3/users/auth')
        .send({ username, password })
      ;({ token } = res.body)
      user = (await usersCol.findOne({ username }))!
    })

    it('removes the student user, their quizzes, and their results', async () => {
      await request(app)
        .delete('/api/v3/users/me')
        .set('x-auth-token', token)
        .expect(204)
      expect(await usersCol.findOne({ username })).toBeNull()
      expect(await quizCol.find({ user: user._id }).toArray()).toHaveLength(0)
      expect(await resultCol.find({ user: user._id }).toArray()).toHaveLength(0)
    })
  })
})
