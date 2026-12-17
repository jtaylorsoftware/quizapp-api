import request from 'supertest'

import express from 'express'
import mongo, { ObjectId } from 'mongodb'

import bootstrap from 'bootstrap-app'
import Quiz from 'persistence/quizzes/quiz-model'

import moment from 'moment'
import { MultipleChoiceQuestion } from 'domain/quizzes/questiontypes'
import { ValidationError } from 'application/common/errors'
import {
  teacherA,
  studentB,
  loadTestData,
  clearTestData,
  teacherB,
} from '../data'

describe('/api/v3/quizzes', () => {
  let dbClient: mongo.MongoClient
  let app: express.Express

  let db: mongo.Db
  let quizzes: mongo.Collection<Quiz>

  beforeAll(async () => {
    ;({ client: dbClient, app: app } = await bootstrap())
    db = await dbClient.db()
    await loadTestData(db)
    quizzes = db.collection('quizzes')
  })

  afterAll(async () => {
    await clearTestData(db)
    await dbClient.close()
  })

  describe('GET /:id', () => {
    const username = teacherA.username
    const password = 'password'
    let token = ''

    const get = (id: string, token?: string, format?: string) => {
      const url =
        `/api/v3/quizzes/${id}` + (format != null ? `?format=${format}` : '')
      return request(app)
        .get(url)
        .set('x-auth-token', token ?? '')
    }

    beforeAll(async () => {
      let res = await request(app)
        .post('/api/v3/users/auth')
        .send({ username, password })
      ;({ token } = res.body)
    })

    it('if no auth token in request returns status 401', async () => {
      await get('abc').expect(401)
    })

    it('if quiz does not exist returns status 404 and a not found error', async () => {
      const res = await get(new ObjectId().toHexString(), token).expect(404)
      expect(res.body.errors).toEqual([
        { field: null, message: 'Quiz could not be found', value: null },
      ])
    })

    it('if quiz id is invalid returns status 404 and a not found error', async () => {
      const res = await get('invalid-id', token).expect(404)
      expect(res.body.errors).toEqual([
        { field: null, message: 'Resource could not be found', value: null },
      ])
    })

    it('if user does not own quiz returns status 403', async () => {
      let res = await request(app)
        .post('/api/v3/users/auth')
        .send({ username: studentB.username, password })
      let { token } = res.body

      const quiz = await quizzes.findOne({ title: 'public quiz' })

      // @ts-ignore
      res = await get(quiz._id.toHexString(), token).expect(403)
    })

    it('by default or if format=full returns status 200 and full quiz', async () => {
      // @ts-ignore
      const expectQuizIsFull = (quiz) => {
        expect(quiz).toHaveProperty('id')
        expect(quiz).not.toHaveProperty('_id')
        expect(quiz).toHaveProperty('createdAt')
        expect(quiz).not.toHaveProperty('date')
        expect(quiz).toHaveProperty('allowedUsers')
        expect(quiz).toHaveProperty('questions')
      }

      const quiz = await quizzes.findOne({ title: 'public quiz' })

      // @ts-ignore
      let res = await get(quiz._id.toHexString(), token).expect(200)
      expectQuizIsFull(res.body)

      // @ts-ignore
      res = await get(quiz._id.toHexString(), token, 'full').expect(200)
      expectQuizIsFull(res.body)
    })

    it('if format=listing returns status 200 and quiz in listing format', async () => {
      // @ts-ignore
      const expectQuizIsListing = (quiz) => {
        expect(quiz).toHaveProperty('id')
        expect(quiz).not.toHaveProperty('_id')
        expect(quiz).toHaveProperty('createdAt')
        expect(quiz).not.toHaveProperty('date')
        expect(quiz).toHaveProperty('resultsCount')
        expect(quiz).toHaveProperty('questionCount')
        expect(quiz).not.toHaveProperty('allowedUsers')
        expect(quiz).not.toHaveProperty('questions')
      }

      const quiz = await quizzes.findOne({ title: 'public quiz' })

      // @ts-ignore
      const res = await get(quiz._id.toHexString(), token, 'listing').expect(
        200
      )
      expectQuizIsListing(res.body)
    })

    describe('/form', () => {
      const get = (id: string, token?: string) => {
        const url = `/api/v3/quizzes/${id}/form`
        return request(app)
          .get(url)
          .set('x-auth-token', token ?? '')
      }
      // @ts-ignore
      const expectIsAnswerForm = (quiz) => {
        expect(quiz).toHaveProperty('id')
        expect(quiz).not.toHaveProperty('_id')
        expect(quiz).toHaveProperty('createdAt')
        expect(quiz).not.toHaveProperty('date')
        expect(quiz).not.toHaveProperty('allowedUsers')
        expect(quiz).not.toHaveProperty('showCorrectAnswers')
        expect(quiz).not.toHaveProperty('allowMultipleResponses')
        expect(quiz).not.toHaveProperty('isPublic')
        expect(quiz).toHaveProperty('publishResults')
      }

      it('if no auth token in request returns status 401', async () => {
        await get('abc').expect(401)
      })

      it('if quiz does not exist returns status 404 and a not found error', async () => {
        const res = await get(new ObjectId().toHexString(), token).expect(404)
        expect(res.body.errors).toEqual([
          { field: null, message: 'Quiz could not be found', value: null },
        ])
      })

      it('if user owns public quiz returns the quiz form', async () => {
        const quiz = await quizzes.findOne({ title: 'public quiz' })
        // @ts-ignore
        const res = await get(quiz._id.toHexString(), token).expect(200)
        expectIsAnswerForm(res.body)
      })

      it('if user owns private quiz returns the quiz form', async () => {
        const quiz = await quizzes.findOne({ title: 'private quiz' })
        // @ts-ignore
        const res = await get(quiz._id.toHexString(), token).expect(200)
        expectIsAnswerForm(res.body)
      })

      it('if quiz is public returns the quiz form for any user', async () => {
        let res = await request(app)
          .post('/api/v3/users/auth')
          .send({ username: studentB.username, password })

        let { token } = res.body
        const quiz = await quizzes.findOne({ title: 'private quiz' })
        // @ts-ignore
        res = await get(quiz._id.toHexString(), token).expect(200)
        expectIsAnswerForm(res.body)
      })

      it('if user is in allowedUsers list of private quiz returns the quiz form', async () => {
        let res = await request(app)
          .post('/api/v3/users/auth')
          .send({ username: studentB.username, password })

        let { token } = res.body
        const quiz = await quizzes.findOne({ title: 'private quiz' })
        // @ts-ignore
        res = await get(quiz._id.toHexString(), token).expect(200)
        expectIsAnswerForm(res.body)
      })
    })
  })

  describe('POST /', () => {
    const username = teacherB.username
    const password = 'password'
    let token = ''

    const post = (token?: string) => {
      return request(app)
        .post('/api/v3/quizzes/')
        .set('x-auth-token', token ?? '')
    }

    beforeAll(async () => {
      let res = await request(app)
        .post('/api/v3/users/auth')
        .send({ username, password })
      ;({ token } = res.body)
    })

    it('if no auth token in request returns status 401', async () => {
      await post().expect(401)
    })

    it('if no quiz is in request returns status 400 and errors', async () => {
      const res = await post(token).send({}).expect(400)
      expect(res.body).toHaveProperty('errors')

      // expected error object keys
      const errorNames = new Set([
        'title',
        'isPublic',
        'expiration',
        'questions',
        'publishResults',
      ])
      expect(res.body.errors).toHaveLength(errorNames.size)

      // expect every error to have a key in set errorNames
      res.body.errors.forEach((error: ValidationError) => {
        expect(error.field).not.toBeNull()
        // @ts-ignore
        expect(errorNames.has(error.field)).toBe(true)
      })
    })

    it('if an allowed username is invalid returns status 400 and only allowedUsers error', async () => {
      const res = await post(token)
        .send({
          title: 'test quiz',
          isPublic: false,
          expiration: moment().add(1, 'd').toISOString(),
          publishResults: true,
          questions: [
            {
              type: 'MultipleChoice',
              text: 'q1',
              correctAnswer: 0,
              answers: [{ text: 'a1' }, { text: 'a2' }],
            },
          ],
          allowedUsers: ['reallylongusernamethatisnotvalid'],
        })
        .expect(400)
      expect(res.body).toHaveProperty('errors')
      expect(res.body.errors).toHaveLength(1)
      expect(res.body.errors[0].field).toEqual('allowedUsers')
    })

    it('if a question is missing a correct answer returns status 400 and questions error', async () => {
      const res = await post(token)
        .send({
          title: 'test quiz',
          isPublic: true,
          expiration: moment().add(1, 'd').toISOString(),
          publishResults: true,
          questions: [
            {
              type: 'MultipleChoice',
              text: 'q1',
              answers: [{ text: 'a1' }, { text: 'a2' }],
            },
          ],
          allowedUsers: [],
        })
        .expect(400)
      expect(res.body).toHaveProperty('errors')
      expect(res.body.errors).toHaveLength(1)
      expect(res.body.errors[0].field).toEqual('questions')
    })

    it('if a question answer is missing text returns status 400 and questions error', async () => {
      const res = await post(token)
        .send({
          title: 'test quiz',
          isPublic: true,
          expiration: moment().add(1, 'd').toISOString(),
          publishResults: true,
          questions: [
            {
              type: 'MultipleChoice',
              text: 'q1',
              correctAnswer: 1,
              answers: [{}, { text: 'a2' }],
            },
          ],
          allowedUsers: [],
        })
        .expect(400)
      expect(res.body).toHaveProperty('errors')
      expect(res.body.errors).toHaveLength(1)
      expect(res.body.errors[0].field).toEqual('questions')
    })

    it('if several questions are invalid returns status 400 and an error for each, with its index', async () => {
      const res = await post(token)
        .send({
          title: 'test quiz',
          isPublic: true,
          expiration: moment().add(1, 'd').toISOString(),
          publishResults: true,
          questions: [
            {
              type: 'MultipleChoice',
              text: '',
              correctAnswer: 0,
              answers: [{ text: 'a1' }, { text: 'a2' }],
            },
            {
              type: 'MultipleChoice',
              text: 'q2',
              correctAnswer: 0,
              answers: [{ text: 'a1' }, { text: 'a2' }],
            },
            { type: 'FillIn', text: 'q3' },
            { text: 'q4', correctAnswer: 'a' },
          ],
        })
        .expect(400)
      expect(res.body.errors).toHaveLength(3)
      expect(res.body.errors).toEqual(
        expect.arrayContaining([
          expect.objectContaining({
            field: 'questions',
            index: 0,
            message: 'Question text must be a non-empty string',
          }),
          expect.objectContaining({
            field: 'questions',
            index: 2,
            message: 'Fill-in correct answer must be a non-empty string',
          }),
          expect.objectContaining({
            field: 'questions',
            index: 3,
            message: 'Question type must be one of: FillIn, MultipleChoice',
          }),
        ])
      )
    })

    it('if settings are not booleans returns status 400 and an error for each', async () => {
      const res = await post(token)
        .send({
          title: 'test quiz',
          isPublic: 'true',
          expiration: moment().add(1, 'd').toISOString(),
          publishResults: true,
          showCorrectAnswers: 'false',
          questions: [
            {
              type: 'MultipleChoice',
              text: 'q1',
              correctAnswer: 0,
              answers: [{ text: 'a1' }, { text: 'a2' }],
            },
          ],
        })
        .expect(400)
      expect(res.body.errors).toHaveLength(2)
      expect(
        res.body.errors.map((error: ValidationError) => error.field).sort()
      ).toEqual(['isPublic', 'showCorrectAnswers'])
    })

    it('if expiration date is in past returns status 400 and expiration error', async () => {
      const res = await post(token)
        .send({
          title: 'test quiz',
          isPublic: false,
          expiration: moment().subtract(1, 'd').toISOString(),
          publishResults: true,
          questions: [
            {
              type: 'MultipleChoice',
              text: 'q1',
              correctAnswer: 0,
              answers: [{ text: 'a1' }, { text: 'a2' }],
            },
          ],
          allowedUsers: [],
        })
        .expect(400)
      expect(res.body).toHaveProperty('errors')
      expect(res.body.errors).toHaveLength(1)
      expect(res.body.errors[0].field).toEqual('expiration')
    })

    it('if quiz is valid returns status 200 and quiz id', async () => {
      const res = await post(token)
        .send({
          title: 'test quiz',
          isPublic: true,
          expiration: moment().add(1, 'd').toISOString(),
          publishResults: true,
          questions: [
            {
              type: 'MultipleChoice',
              text: 'q1',
              correctAnswer: 0,
              answers: [{ text: 'a1' }, { text: 'a2' }],
            },
          ],
          allowedUsers: [],
        })
        .expect(200)
      expect(res.body).toHaveProperty('id')
    })

    it('if the token user no longer exists returns status 401 and errors and does not create quiz', async () => {
      const username = 'tempteacher'
      let res = await request(app)
        .post('/api/v3/users/')
        .send({
          username,
          password,
          email: 'tempteacher@email.com',
          role: 'teacher',
        })
        .expect(200)

      const { token: staleToken } = res.body
      const userId = (await db.collection('users').findOne({ username }))!._id

      await request(app)
        .delete('/api/v3/users/me')
        .set('x-auth-token', staleToken)
        .expect(204)

      res = await post(staleToken)
        .send({
          title: 'orphan quiz',
          isPublic: true,
          expiration: moment().add(1, 'd').toISOString(),
          publishResults: true,
          questions: [
            {
              type: 'MultipleChoice',
              text: 'q1',
              correctAnswer: 0,
              answers: [{ text: 'a1' }, { text: 'a2' }],
            },
          ],
          allowedUsers: [],
        })
        .expect(401)
      expect(res.body).toHaveProperty('errors')
      expect(res.body.errors).toHaveLength(1)
      expect(await quizzes.findOne({ title: 'orphan quiz' })).toBeNull()
      expect(await quizzes.findOne({ user: userId })).toBeNull()
    })
  })

  describe('PUT :id/edit', () => {
    const username = teacherB.username
    const password = 'password'
    let token = ''

    const put = (id: string, token?: string) => {
      return request(app)
        .put(`/api/v3/quizzes/${id}/edit`)
        .set('x-auth-token', token ?? '')
    }

    // The quiz as a v3 client sends it back: with its id as `id`
    const withId = (quiz: any) => ({ ...quiz, id: quiz._id.toHexString() })

    beforeAll(async () => {
      let res = await request(app)
        .post('/api/v3/users/auth')
        .send({ username, password })
      ;({ token } = res.body)
    })

    it('if no auth token in request returns status 401', async () => {
      await put('abc').expect(401)
    })

    it('if quiz does not exist returns status 400', async () => {
      await put('abc', token).expect(400)
    })

    it('if user does not own quiz returns status 403', async () => {
      // Authenticate as a user that does not own the quiz (teacherB owns the quiz)
      let res = await request(app)
        .post('/api/v3/users/auth')
        .send({ username: teacherA.username, password })

      let { token } = res.body
      const quiz = await quizzes.findOne({ title: 'test quiz' })
      // @ts-ignore
      await put(quiz._id.toHexString(), token).send(withId(quiz)).expect(403)
    })

    it('if the body id is missing returns status 400 and errors', async () => {
      const quiz: any = await quizzes.findOne({ title: 'test quiz' })
      const res = await put(quiz._id.toHexString(), token)
        .send(quiz)
        .expect(400)
      expect(res.body.errors).toHaveLength(1)
      expect(res.body.errors[0].field).toEqual('id')
    })

    it('if the body id does not match the path id returns status 400 and errors', async () => {
      const quiz: any = await quizzes.findOne({ title: 'test quiz' })
      const res = await put(quiz._id.toHexString(), token)
        .send({ ...quiz, id: new ObjectId().toHexString() })
        .expect(400)
      expect(res.body.errors).toHaveLength(1)
      expect(res.body.errors[0].field).toEqual('id')
    })

    it('if expiration is not an ISO-8601 date returns status 400 and errors', async () => {
      const quiz: any = await quizzes.findOne({ title: 'test quiz' })
      const res = await put(quiz._id.toHexString(), token)
        .send({ ...withId(quiz), expiration: 'tomorrow' })
        .expect(400)
      expect(res.body.errors).toHaveLength(1)
      expect(res.body.errors[0].field).toEqual('expiration')
    })

    it('if title is empty in edits returns status 400 and errors', async () => {
      const quiz = await quizzes.findOne({ title: 'test quiz' })
      // @ts-ignore
      const res = await put(quiz._id.toHexString(), token)
        .send({
          ...withId(quiz),
          title: '',
        })
        .expect(400)
      expect(res.body).toHaveProperty('errors')
      expect(res.body.errors).toHaveLength(1)
      expect(res.body.errors[0].field).toEqual('title')
    })

    it('if isPublic is missing returns status 400 and errors', async () => {
      const quiz = await quizzes.findOne({ title: 'test quiz' })
      // @ts-ignore
      delete quiz.isPublic

      // @ts-ignore
      const res = await put(quiz._id.toHexString(), token)
        // @ts-ignore
        .send(withId(quiz))
        .expect(400)
      expect(res.body).toHaveProperty('errors')
      expect(res.body.errors).toHaveLength(1)
      expect(res.body.errors[0].field).toEqual('isPublic')
    })

    it('if allowedUsers has an invalid username returns status 400 and errors', async () => {
      // @ts-ignore
      const { allowedUsers, ...quiz } = await quizzes.findOne({
        title: 'test quiz',
      })
      // @ts-ignore
      quiz['allowedUsers'] = [...allowedUsers, 'a really invalid username']

      const res = await put(quiz._id.toHexString(), token)
        .send(withId(quiz))
        .expect(400)
      expect(res.body).toHaveProperty('errors')
      expect(res.body.errors).toHaveLength(1)
      expect(res.body.errors[0].field).toEqual('allowedUsers')
    })

    it('if questions are missing returns status 400 and errors', async () => {
      const quiz = await quizzes.findOne({ title: 'test quiz' })
      // @ts-ignore
      delete quiz.questions

      // @ts-ignore
      const res = await put(quiz._id.toHexString(), token)
        // @ts-ignore
        .send(withId(quiz))
        .expect(400)
      expect(res.body).toHaveProperty('errors')
      expect(res.body.errors).toHaveLength(1)
      expect(res.body.errors[0].field).toEqual('questions')
    })

    it('if questions are missing correct answers status 400 and errors', async () => {
      const quiz: any = await quizzes.findOne({ title: 'test quiz' })
      quiz.questions = [
        {
          text: 'question',
          answers: [{ text: 'a1' }, { text: 'a2' }],
        },
      ]

      const res = await put(quiz._id.toHexString(), token)
        .send(withId(quiz))
        .expect(400)
      expect(res.body).toHaveProperty('errors')
      expect(res.body.errors).toHaveLength(1)
      expect(res.body.errors[0].field).toEqual('questions')
    })

    it('if a question has invalid answers returns status 400 and errors', async () => {
      const quiz: any = await quizzes.findOne({ title: 'test quiz' })
      quiz.questions = [
        {
          text: 'question',
          answers: [{}],
        },
      ]

      const res = await put(quiz._id.toHexString(), token)
        .send(withId(quiz))
        .expect(400)
      expect(res.body).toHaveProperty('errors')
      expect(res.body.errors).toHaveLength(1)
      expect(res.body.errors[0].field).toEqual('questions')
    })

    it('if a question correctAnswer has changed returns status 409 and errors', async () => {
      const quiz = await quizzes.findOne({ title: 'test quiz' })
      // @ts-ignore
      const question = quiz.questions[0] as MultipleChoiceQuestion
      // @ts-ignore
      quiz.questions[0] = {
        ...question,
        correctAnswer: (question.correctAnswer + 1) % question.answers.length,
      }

      // @ts-ignore
      const res = await put(quiz._id.toHexString(), token)
        // @ts-ignore
        .send(withId(quiz))
        .expect(409)
      expect(res.body).toHaveProperty('errors')
      expect(res.body.errors).toHaveLength(1)
      expect(res.body.errors[0].field).toEqual('questions')
    })

    it('if a question has been added returns status 409 and errors', async () => {
      const quiz: any = await quizzes.findOne({ title: 'test quiz' })
      quiz.questions.push({
        type: 'MultipleChoice',
        text: 'q2',
        correctAnswer: 0,
        answers: [{ text: 'a' }, { text: 'b' }],
      })

      const res = await put(quiz._id.toHexString(), token)
        .send(withId(quiz))
        .expect(409)
      expect(res.body).toHaveProperty('errors')
      expect(res.body.errors).toHaveLength(1)
      expect(res.body.errors[0].field).toEqual('questions')
    })

    it('if an answer has been added to a question returns status 409 and errors', async () => {
      const quiz: any = await quizzes.findOne({ title: 'test quiz' })
      quiz.questions[0] = {
        ...quiz.questions[0],
        answers: [
          ...quiz.questions[0].answers,
          {
            text: 'abc',
          },
        ],
      }
      const res = await put(quiz._id.toHexString(), token)
        .send(withId(quiz))
        .expect(409)
      expect(res.body).toHaveProperty('errors')
      expect(res.body.errors).toHaveLength(1)
      expect(res.body.errors[0].field).toEqual('questions')
    })
  })

  describe('DELETE /:id', () => {
    const username = teacherB.username
    const password = 'password'
    let token = ''

    const deleteQuiz = (id: string, token?: string) => {
      return request(app)
        .delete(`/api/v3/quizzes/${id}`)
        .set('x-auth-token', token ?? '')
    }

    beforeAll(async () => {
      let res = await request(app)
        .post('/api/v3/users/auth')
        .send({ username, password })
      ;({ token } = res.body)
    })

    it('if no auth token in request returns status 401', async () => {
      await deleteQuiz('abc123').expect(401)
    })

    it('if quiz does not exist returns error 404', async () => {
      await deleteQuiz(new ObjectId().toHexString(), token).expect(404)
    })

    it('if quiz id is invalid returns error 404 and a not found error', async () => {
      const res = await deleteQuiz('invalid-id', token).expect(404)
      expect(res.body.errors).toEqual([
        { field: null, message: 'Resource could not be found', value: null },
      ])
    })

    it('if user does not own quiz returns error 403', async () => {
      // Authenticate as a user that does not own the quiz (teacherB owns the quiz)
      let res = await request(app)
        .post('/api/v3/users/auth')
        .send({ username: teacherA.username, password })

      let { token } = res.body
      const quiz = await quizzes.findOne({ title: 'test quiz' })
      // @ts-ignore
      await deleteQuiz(quiz._id.toHexString(), token).expect(403)
    })

    it('if user does own quiz returns status 204', async () => {
      const quiz = await quizzes.findOne({ title: 'test quiz' })
      // @ts-ignore
      await deleteQuiz(quiz._id.toHexString(), token).expect(204)
    })
  })
})
