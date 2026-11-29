import { Collection, ObjectId } from 'mongodb'
import Result from 'models/result'
import { GradedAnswer } from 'models/answertypes'
import ResultRepository from './result'
import { InvalidObjectIdError } from './errors'
import {
  MongoMemoryContext,
  startMongoMemoryServer,
  stopMongoMemoryServer,
} from '@test-helpers/mongo-memory'

describe('ResultRepository', () => {
  let mongo: MongoMemoryContext
  let results: Collection<Result>
  let repository: ResultRepository

  beforeAll(async () => {
    mongo = await startMongoMemoryServer('result-repository-tests')
    results = mongo.db.collection<Result>('results')
  })

  afterAll(async () => {
    await stopMongoMemoryServer(mongo)
  })

  beforeEach(async () => {
    await results.deleteMany({})
    repository = new ResultRepository(results)
  })

  function createResult(
    user: ObjectId,
    quiz: ObjectId,
    quizOwner: ObjectId
  ): Result {
    const answers: GradedAnswer[] = [
      {
        type: 'MultipleChoice',
        choice: 0,
        isCorrect: true,
      },
    ]
    return new Result(user, quiz, quizOwner, answers, 1)
  }

  it('finds a result by user and quiz id', async () => {
    const user = new ObjectId()
    const quiz = new ObjectId()
    const owner = new ObjectId()
    await results.insertOne(createResult(user, quiz, owner))

    const found = await repository.findByUserAndQuizId(user, quiz)
    expect(found).not.toBeNull()
    expect(found?.user.toString()).toEqual(user.toString())
    expect(found?.quiz.toString()).toEqual(quiz.toString())
  })

  it('throws for invalid ids in findByUserAndQuizId', async () => {
    await expect(
      repository.findByUserAndQuizId('bad-id', new ObjectId())
    ).rejects.toBeInstanceOf(InvalidObjectIdError)
  })

  it('finds all results by quiz id and throws for invalid quiz id', async () => {
    const quiz = new ObjectId()
    const owner = new ObjectId()
    await results.insertMany([
      createResult(new ObjectId(), quiz, owner),
      createResult(new ObjectId(), quiz, owner),
      createResult(new ObjectId(), new ObjectId(), owner),
    ])

    const found = await repository.findAllByQuizId(quiz)
    expect(found).toHaveLength(2)

    await expect(repository.findAllByQuizId('bad-id')).rejects.toBeInstanceOf(
      InvalidObjectIdError
    )
  })

  it('finds result ids by quiz id, oldest first, and throws for invalid quiz id', async () => {
    const quiz = new ObjectId()
    const owner = new ObjectId()
    const forQuiz = [
      createResult(new ObjectId(), quiz, owner),
      createResult(new ObjectId(), quiz, owner),
    ]
    await results.insertMany([
      ...forQuiz,
      createResult(new ObjectId(), new ObjectId(), owner),
    ])

    const ids = await repository.findIdsByQuizId(quiz)
    expect(ids.map((id) => id.toString())).toEqual(
      forQuiz.map((result) => result._id!.toString())
    )

    await expect(repository.findIdsByQuizId('bad-id')).rejects.toBeInstanceOf(
      InvalidObjectIdError
    )
  })

  it('finds results and result ids by user id, oldest first, and throws for invalid user id', async () => {
    const user = new ObjectId()
    const owner = new ObjectId()
    const byUser = [
      createResult(user, new ObjectId(), owner),
      createResult(user, new ObjectId(), owner),
    ]
    await results.insertMany([
      ...byUser,
      createResult(new ObjectId(), new ObjectId(), owner),
    ])
    const expectedIds = byUser.map((result) => result._id!.toString())

    const found = await repository.findByUserId(user)
    expect(found.map((result) => result._id.toString())).toEqual(expectedIds)

    const ids = await repository.findIdsByUserId(user)
    expect(ids.map((id) => id.toString())).toEqual(expectedIds)

    await expect(repository.findByUserId('bad-id')).rejects.toBeInstanceOf(
      InvalidObjectIdError
    )
    await expect(repository.findIdsByUserId('bad-id')).rejects.toBeInstanceOf(
      InvalidObjectIdError
    )
  })

  it('pages results by quiz id, newest first, and throws for invalid quiz id', async () => {
    const quiz = new ObjectId()
    const owner = new ObjectId()
    const forQuiz = [
      createResult(new ObjectId(), quiz, owner),
      createResult(new ObjectId(), quiz, owner),
      createResult(new ObjectId(), quiz, owner),
    ]
    await results.insertMany([
      ...forQuiz,
      createResult(new ObjectId(), new ObjectId(), owner),
    ])
    const expectedIds = forQuiz
      .map((result) => result._id!.toString())
      .reverse()

    const first = await repository.findPageByQuizId(quiz, { limit: 2 })
    expect(first).toMatchObject({ total: 3, page: 1, limit: 2 })
    expect(first.items.map((result) => result._id.toString())).toEqual(
      expectedIds.slice(0, 2)
    )

    const second = await repository.findPageByQuizId(quiz, {
      page: 2,
      limit: 2,
    })
    expect(second.items.map((result) => result._id.toString())).toEqual(
      expectedIds.slice(2)
    )

    await expect(repository.findPageByQuizId('bad-id')).rejects.toBeInstanceOf(
      InvalidObjectIdError
    )
  })

  it('pages results by user id, newest first, and throws for invalid user id', async () => {
    const user = new ObjectId()
    const owner = new ObjectId()
    const owned = [
      createResult(user, new ObjectId(), owner),
      createResult(user, new ObjectId(), owner),
      createResult(user, new ObjectId(), owner),
    ]
    await results.insertMany([
      ...owned,
      createResult(new ObjectId(), new ObjectId(), owner),
    ])
    const expectedIds = owned.map((result) => result._id!.toString()).reverse()

    const first = await repository.findPageByUserId(user, { limit: 2 })
    expect(first).toMatchObject({ total: 3, page: 1, limit: 2 })
    expect(first.items.map((result) => result._id.toString())).toEqual(
      expectedIds.slice(0, 2)
    )

    const second = await repository.findPageByUserId(user, {
      page: 2,
      limit: 2,
    })
    expect(second.items.map((result) => result._id.toString())).toEqual(
      expectedIds.slice(2)
    )

    await expect(repository.findPageByUserId('bad-id')).rejects.toBeInstanceOf(
      InvalidObjectIdError
    )
  })

  it('deletes results by user id', async () => {
    const user = new ObjectId()
    const owner = new ObjectId()
    await results.insertMany([
      createResult(user, new ObjectId(), owner),
      createResult(user, new ObjectId(), owner),
      createResult(new ObjectId(), new ObjectId(), owner),
    ])

    const deletedCount = await repository.deleteByUserId(user)
    expect(deletedCount).toEqual(2)
  })

  it('deletes results by quiz id', async () => {
    const quiz = new ObjectId()
    const owner = new ObjectId()
    await results.insertMany([
      createResult(new ObjectId(), quiz, owner),
      createResult(new ObjectId(), quiz, owner),
      createResult(new ObjectId(), new ObjectId(), owner),
    ])

    const deletedCount = await repository.deleteByQuizId(quiz)
    expect(deletedCount).toEqual(2)
  })

  it('deletes results when quiz id is in list and throws for invalid ids', async () => {
    const owner = new ObjectId()
    const quiz1 = new ObjectId()
    const quiz2 = new ObjectId()
    const quiz3 = new ObjectId()

    await results.insertMany([
      createResult(new ObjectId(), quiz1, owner),
      createResult(new ObjectId(), quiz2, owner),
      createResult(new ObjectId(), quiz3, owner),
    ])

    const deletedCount = await repository.deleteIfQuizIdIn([quiz1, quiz2])
    expect(deletedCount).toEqual(2)

    await expect(
      repository.deleteIfQuizIdIn([quiz3.toString(), 'bad-id'])
    ).rejects.toBeInstanceOf(InvalidObjectIdError)

    const remaining = await results.countDocuments({})
    expect(remaining).toEqual(1)
  })

  it('throws for invalid ids in delete methods', async () => {
    await expect(repository.deleteByUserId('bad-id')).rejects.toBeInstanceOf(
      InvalidObjectIdError
    )
    await expect(repository.deleteByQuizId('bad-id')).rejects.toBeInstanceOf(
      InvalidObjectIdError
    )
  })
})
