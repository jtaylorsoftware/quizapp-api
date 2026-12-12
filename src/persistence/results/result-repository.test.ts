import { Collection, ObjectId } from 'mongodb'
import Result from './result-model'
import { GradedAnswer } from 'domain/results/answertypes'
import ResultRepository from 'persistence/results/result-repository'
import { InvalidIdError } from 'domain/common/errors'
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

    const found = await repository.findByUserAndQuizId(
      user.toHexString(),
      quiz.toHexString()
    )
    expect(found).not.toBeNull()
    expect(found?.user.toString()).toEqual(user.toString())
    expect(found?.quiz.toString()).toEqual(quiz.toString())
  })

  it('throws for invalid ids in findByUserAndQuizId', async () => {
    await expect(
      repository.findByUserAndQuizId('bad-id', new ObjectId().toHexString())
    ).rejects.toBeInstanceOf(InvalidIdError)
  })

  it('finds all results by quiz id, oldest first, and throws for invalid quiz id', async () => {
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

    const found = await repository.findByQuizId(quiz.toHexString())
    expect(found.map((result) => result.id)).toEqual(
      forQuiz.map((result) => result._id!.toString())
    )
    expect(found[0].quiz).toEqual(quiz.toHexString())

    await expect(repository.findByQuizId('bad-id')).rejects.toBeInstanceOf(
      InvalidIdError
    )
  })

  it('finds result ids by user id, oldest first, and throws for invalid user id', async () => {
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

    const ids = await repository.findIdsByUserId(user.toHexString())
    expect(ids).toEqual(byUser.map((result) => result._id!.toString()))

    await expect(repository.findIdsByUserId('bad-id')).rejects.toBeInstanceOf(
      InvalidIdError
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

    const deletedCount = await repository.deleteByUserId(user.toHexString())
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

    const deletedCount = await repository.deleteByQuizId(quiz.toHexString())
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

    const deletedCount = await repository.deleteIfQuizIdIn([
      quiz1.toHexString(),
      quiz2.toHexString(),
    ])
    expect(deletedCount).toEqual(2)

    await expect(
      repository.deleteIfQuizIdIn([quiz3.toHexString(), 'bad-id'])
    ).rejects.toBeInstanceOf(InvalidIdError)

    const remaining = await results.countDocuments({})
    expect(remaining).toEqual(1)
  })

  it('throws for invalid ids in delete methods', async () => {
    await expect(repository.deleteByUserId('bad-id')).rejects.toBeInstanceOf(
      InvalidIdError
    )
    await expect(repository.deleteByQuizId('bad-id')).rejects.toBeInstanceOf(
      InvalidIdError
    )
  })

  it('inserts a result, returning it saved, and finds it by id with string ids and no _id', async () => {
    const user = new ObjectId().toHexString()
    const quiz = new ObjectId().toHexString()
    const quizOwner = new ObjectId().toHexString()
    const { answers } = createResult(
      new ObjectId(),
      new ObjectId(),
      new ObjectId()
    )

    const inserted = await repository.insert({
      user,
      quiz,
      quizOwner,
      answers,
      score: 1,
    })
    const { id } = inserted

    const stored = await results.findOne({ _id: new ObjectId(id) })
    expect(stored?.quiz).toEqual(new ObjectId(quiz))

    const found = await repository.findById(id)
    expect(found).not.toHaveProperty('_id')
    expect(found).toMatchObject({
      id,
      user,
      quiz,
      quizOwner,
      answers,
      score: 1,
    })
    expect(inserted).toEqual(found)
  })
})
