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
  teacherAQuizzes,
  results,
} from '../data'

describe('/api/v2/quizzes', () => {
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
        `/api/v2/quizzes/${id}` + (format != null ? `?format=${format}` : '')
      return request(app)
        .get(url)
        .set('x-auth-token', token ?? '')
    }

    beforeAll(async () => {
      let res = await request(app)
        .post('/api/v2/users/auth')
        .send({ username, password })
      ;({ token } = res.body)
    })

    it('if no auth token in request returns status 401', async () => {
      await get('abc').expect(401)
    })

    it('if user does not own quiz returns status 403', async () => {
      let res = await request(app)
        .post('/api/v2/users/auth')
        .send({ username: studentB.username, password })
      let { token } = res.body

      const quiz = await quizzes.findOne({ title: 'public quiz' })

      // @ts-ignore
      res = await get(quiz._id.toHexString(), token).expect(403)
    })

    it("full format includes the ids of the quiz's results", async () => {
      const quiz = teacherAQuizzes[0]
      const expectedIds = results
        .filter((result) => result.quiz.equals(quiz._id!))
        .map((result) => result._id!.toHexString())
      expect(expectedIds).toHaveLength(1)

      const res = await get(quiz._id!.toHexString(), token).expect(200)
      expect(res.body.results).toEqual(expectedIds)
    })

    it('by default or if format=full returns status 200 and full quiz', async () => {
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

      const quiz = await quizzes.findOne({ title: 'public quiz' })

      // @ts-ignore
      const res = await get(quiz._id.toHexString(), token, 'listing').expect(
        200
      )
      expectQuizIsListing(res.body)
    })

    describe('/form', () => {
      const get = (id: string, token?: string) => {
        const url = `/api/v2/quizzes/${id}/form`
        return request(app)
          .get(url)
          .set('x-auth-token', token ?? '')
      }
      // @ts-ignore
      const expectIsAnswerForm = (quiz) => {
        expect(quiz).toHaveProperty('_id')
        expect(quiz).not.toHaveProperty('id')
        expect(quiz).toHaveProperty('date')
        expect(quiz).not.toHaveProperty('createdAt')
        expect(quiz).not.toHaveProperty('allowedUsers')
        expect(quiz).not.toHaveProperty('showCorrectAnswers')
        expect(quiz).not.toHaveProperty('allowMultipleResponses')
        expect(quiz).not.toHaveProperty('isPublic')
        expect(quiz).not.toHaveProperty('results')
        expect(quiz).toHaveProperty('publishResults')
      }

      it('if no auth token in request returns status 401', async () => {
        await get('abc').expect(401)
      })

      it('if quiz does not exist returns status 404 and no body', async () => {
        const res = await get(new ObjectId().toHexString(), token).expect(404)
        expect(res.text).toEqual('')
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
          .post('/api/v2/users/auth')
          .send({ username: studentB.username, password })

        let { token } = res.body
        const quiz = await quizzes.findOne({ title: 'private quiz' })
        // @ts-ignore
        res = await get(quiz._id.toHexString(), token).expect(200)
        expectIsAnswerForm(res.body)
      })

      it('if user is in allowedUsers list of private quiz returns the quiz form', async () => {
        let res = await request(app)
          .post('/api/v2/users/auth')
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
        .post('/api/v2/quizzes/')
        .set('x-auth-token', token ?? '')
    }

    beforeAll(async () => {
      let res = await request(app)
        .post('/api/v2/users/auth')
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

    it('if several questions are invalid returns status 400 and one questions error', async () => {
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
      expect(res.body.errors).toHaveLength(1)
      expect(res.body.errors[0].field).toEqual('questions')
      expect(res.body.errors[0]).not.toHaveProperty('index')
    })

    it('if a question has no type returns status 400 and questions error', async () => {
      const res = await post(token)
        .send({
          title: 'test quiz',
          isPublic: true,
          expiration: moment().add(1, 'd').toISOString(),
          publishResults: true,
          questions: [
            {
              text: 'q1',
              correctAnswer: 0,
              answers: [{ text: 'a1' }, { text: 'a2' }],
            },
          ],
        })
        .expect(400)
      expect(res.body.errors).toHaveLength(1)
      expect(res.body.errors[0].field).toEqual('questions')
      expect(res.body.errors[0].message).toMatch('invalid type')
    })

    it('if isPublic is not a boolean returns status 400 and isPublic error', async () => {
      const res = await post(token)
        .send({
          title: 'test quiz',
          isPublic: 'false',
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
        })
        .expect(400)
      expect(res.body.errors).toHaveLength(1)
      expect(res.body.errors[0].field).toEqual('isPublic')
    })

    it('if showCorrectAnswers is not a boolean returns status 400 and showCorrectAnswers error', async () => {
      const res = await post(token)
        .send({
          title: 'test quiz',
          isPublic: false,
          showCorrectAnswers: 'true',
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
        })
        .expect(400)
      expect(res.body.errors).toHaveLength(1)
      expect(res.body.errors[0].field).toEqual('showCorrectAnswers')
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
  })

  describe('PUT :id/edit', () => {
    const username = teacherB.username
    const password = 'password'
    let token = ''

    const put = (id: string, token?: string) => {
      return request(app)
        .put(`/api/v2/quizzes/${id}/edit`)
        .set('x-auth-token', token ?? '')
    }

    beforeAll(async () => {
      let res = await request(app)
        .post('/api/v2/users/auth')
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
        .post('/api/v2/users/auth')
        .send({ username: teacherA.username, password })

      let { token } = res.body
      const quiz = await quizzes.findOne({ title: 'test quiz' })
      // @ts-ignore
      await put(quiz._id.toHexString(), token).send(quiz).expect(403)
    })

    it('if the body _id is missing returns status 400 and errors', async () => {
      const { _id, ...quiz }: any = await quizzes.findOne({
        title: 'test quiz',
      })
      const res = await put(_id.toHexString(), token).send(quiz).expect(400)
      expect(res.body.errors).toHaveLength(1)
      expect(res.body.errors[0].field).toEqual('_id')
    })

    it('if the body _id does not match the path id returns status 400 and errors', async () => {
      const quiz: any = await quizzes.findOne({ title: 'test quiz' })
      const res = await put(quiz._id.toHexString(), token)
        .send({ ...quiz, _id: new ObjectId().toHexString() })
        .expect(400)
      expect(res.body.errors).toHaveLength(1)
      expect(res.body.errors[0].field).toEqual('_id')
    })

    it('if expiration is not an ISO-8601 date returns status 400 and errors', async () => {
      const quiz: any = await quizzes.findOne({ title: 'test quiz' })
      const res = await put(quiz._id.toHexString(), token)
        .send({ ...quiz, expiration: 'tomorrow' })
        .expect(400)
      expect(res.body.errors).toHaveLength(1)
      expect(res.body.errors[0].field).toEqual('expiration')
    })

    it('if title is empty in edits returns status 400 and errors', async () => {
      const quiz = await quizzes.findOne({ title: 'test quiz' })
      // @ts-ignore
      const res = await put(quiz._id.toHexString(), token)
        .send({
          ...quiz,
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
        .send(quiz)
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
        .send(quiz)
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
        .send(quiz)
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
        .send(quiz)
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
        .send(quiz)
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
        .send(quiz)
        .expect(409)
      // v2 sends the error as the service made it, without a value
      expect(res.body.errors).toEqual([
        {
          field: 'questions',
          message:
            'Cannot change correctAnswers or number of questions for existing quiz',
        },
      ])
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
        .send(quiz)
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
        .send(quiz)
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
        .delete(`/api/v2/quizzes/${id}`)
        .set('x-auth-token', token ?? '')
    }

    beforeAll(async () => {
      let res = await request(app)
        .post('/api/v2/users/auth')
        .send({ username, password })
      ;({ token } = res.body)
    })

    it('if no auth token in request returns status 401', async () => {
      await deleteQuiz('abc123').expect(401)
    })

    it('if quiz does not exist returns error 404', async () => {
      await deleteQuiz(new ObjectId().toHexString(), token).expect(404)
    })

    it('if quiz id is invalid returns error 400', async () => {
      await deleteQuiz('invalid-id', token).expect(400)
    })

    it('if user does not own quiz returns error 403', async () => {
      // Authenticate as a user that does not own the quiz (teacherB owns the quiz)
      let res = await request(app)
        .post('/api/v2/users/auth')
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
