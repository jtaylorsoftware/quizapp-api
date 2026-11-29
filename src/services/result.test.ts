import { ObjectId } from 'mongodb'
import { Answer } from 'models/answertypes'
import ResultService from './result'
import {
  createQuizRepoMock,
  createResultRepoMock,
  createUserRepoMock,
  QuizRepoMock,
  pageOf,
  ResultRepoMock,
  UserRepoMock,
} from '@test-helpers/repo-mocks'
import {
  createResultEntity,
  createQuizEntity,
  createQuestion,
} from '@test-helpers/create-entity'

describe('ResultService', () => {
  let quizRepo: QuizRepoMock
  let resultRepo: ResultRepoMock
  let userRepo: UserRepoMock
  let service: ResultService

  beforeEach(() => {
    quizRepo = createQuizRepoMock()
    resultRepo = createResultRepoMock()
    userRepo = createUserRepoMock()

    service = new ResultService(quizRepo, resultRepo, userRepo)
  })

  it('returns listing with redacted score/answers when quiz results are unpublished', async () => {
    const quizId = new ObjectId()
    const ownerId = new ObjectId()
    const userId = new ObjectId()
    const result = createResultEntity({
      quiz: quizId,
      quizOwner: ownerId,
      user: userId,
      answers: [{ type: 'MultipleChoice', choice: 0, isCorrect: true }],
      score: 1,
    })

    resultRepo.findPageByUserId.mockResolvedValue(pageOf([result]))
    userRepo.getUsernames
      .mockResolvedValueOnce(['owner'])
      .mockResolvedValueOnce(['student'])
    quizRepo.findById.mockResolvedValue(
      createQuizEntity({
        _id: quizId,
        user: ownerId,
        title: 'Quiz title',
        publishResults: false,
      })
    )

    const { items: listings } = await service.getAllResultsByUserAsListing(
      userId.toString(),
      userId.toString()
    )

    expect(listings).toHaveLength(1)
    expect(listings[0]).not.toHaveProperty('answers')
    expect(listings[0]).not.toHaveProperty('score')
    expect(listings[0]).toMatchObject({
      quizTitle: 'Quiz title',
      ownerUsername: 'owner',
      username: 'student',
    })
  })

  it("lists all of a user's results unpaged, redacting unpublished ones and leaving out ones the request user cannot view", async () => {
    const quizId = new ObjectId()
    const ownerId = new ObjectId()
    const userId = new ObjectId()
    const viewable = createResultEntity({
      quiz: quizId,
      quizOwner: ownerId,
      user: userId,
      answers: [{ type: 'MultipleChoice', choice: 0, isCorrect: true }],
      score: 1,
    })
    // Neither submitted by nor for a quiz owned by the request user
    const hidden = createResultEntity({
      quiz: quizId,
      quizOwner: new ObjectId(),
      user: new ObjectId(),
    })

    resultRepo.findByUserId.mockResolvedValue([viewable, hidden])
    userRepo.getUsernames.mockResolvedValue(['name'])
    quizRepo.findById.mockResolvedValue(
      createQuizEntity({ _id: quizId, user: ownerId, publishResults: false })
    )

    const full = await service.listResultsByUserAsFull(
      userId.toString(),
      userId.toString()
    )
    expect(full).toHaveLength(1)
    expect(full[0]._id).toEqual(viewable._id.toHexString())
    expect(full[0]).not.toHaveProperty('answers')
    expect(full[0]).not.toHaveProperty('score')

    const listings = await service.listResultsByUserAsListing(
      userId.toString(),
      userId.toString()
    )
    expect(listings).toHaveLength(1)
    expect(listings[0]).not.toHaveProperty('score')
    expect(resultRepo.findPageByUserId).not.toHaveBeenCalled()
  })

  it('throws on forbidden access when requesting another users result', async () => {
    const quizId = new ObjectId()
    const ownerId = new ObjectId()
    const userId = new ObjectId()

    resultRepo.findByUserAndQuizId.mockResolvedValue(
      createResultEntity({ quiz: quizId, quizOwner: ownerId, user: userId })
    )

    await expect(
      service.getFullUserResultForQuiz(
        userId.toString(),
        quizId.toString(),
        new ObjectId().toString()
      )
    ).rejects.toMatchObject({ name: 'PermissionError' })
  })

  it('returns full results for quiz owner only', async () => {
    const quizId = new ObjectId()
    const ownerId = new ObjectId()

    quizRepo.findById.mockResolvedValueOnce(
      createQuizEntity({ _id: quizId, user: ownerId, publishResults: true })
    )
    resultRepo.findPageByQuizId.mockResolvedValueOnce(
      pageOf([createResultEntity({ quiz: quizId, quizOwner: ownerId })])
    )
    userRepo.getUsernames
      .mockResolvedValueOnce(['owner'])
      .mockResolvedValueOnce(['student'])
    quizRepo.findById.mockResolvedValueOnce(
      createQuizEntity({
        _id: quizId,
        user: ownerId,
        title: 'Quiz title',
        publishResults: true,
      })
    )

    const { items: fullResults, total } =
      await service.getAllFullResultsForQuiz(
        quizId.toString(),
        ownerId.toString()
      )
    expect(fullResults).toHaveLength(1)
    expect(total).toEqual(1)

    quizRepo.findById.mockResolvedValueOnce(
      createQuizEntity({ _id: quizId, user: ownerId })
    )
    await expect(
      service.getAllFullResultsForQuiz(
        quizId.toString(),
        new ObjectId().toString()
      )
    ).rejects.toMatchObject({ name: 'PermissionError' })
  })

  it('lists all results for a quiz unpaged, for the quiz owner only', async () => {
    const quizId = new ObjectId()
    const ownerId = new ObjectId()
    const quiz = createQuizEntity({ _id: quizId, user: ownerId })

    quizRepo.findById.mockResolvedValue(quiz)
    resultRepo.findAllByQuizId.mockResolvedValue([
      createResultEntity({ quiz: quizId, quizOwner: ownerId }),
      createResultEntity({ quiz: quizId, quizOwner: ownerId }),
    ])
    userRepo.getUsernames.mockResolvedValue(['name'])

    const full = await service.listFullResultsForQuiz(
      quizId.toString(),
      ownerId.toString()
    )
    expect(full).toHaveLength(2)
    expect(full[0]).toHaveProperty('answers')

    const listings = await service.listResultListingForQuiz(
      quizId.toString(),
      ownerId.toString()
    )
    expect(listings).toHaveLength(2)
    expect(listings[0]).not.toHaveProperty('answers')
    expect(resultRepo.findPageByQuizId).not.toHaveBeenCalled()

    await expect(
      service.listFullResultsForQuiz(
        quizId.toString(),
        new ObjectId().toString()
      )
    ).rejects.toMatchObject({ name: 'PermissionError' })
    await expect(
      service.listResultListingForQuiz(
        quizId.toString(),
        new ObjectId().toString()
      )
    ).rejects.toMatchObject({ name: 'PermissionError' })
  })

  it('returns validation error when userId is invalid in createResult', async () => {
    const [id, errors] = await service.createResult(
      [],
      'bad-id',
      new ObjectId().toString()
    )

    expect(id).toBeNull()
    expect(errors).toEqual([
      {
        field: 'userId',
        message: 'userId does not represent a valid id',
        value: 'bad-id',
      },
    ])
    expect(quizRepo.findById).not.toHaveBeenCalled()
  })

  it('throws typed errors from createResult when quiz is missing or forbidden', async () => {
    const userId = new ObjectId().toString()
    const quizId = new ObjectId().toString()

    quizRepo.findById.mockResolvedValueOnce(null)
    await expect(
      service.createResult([], userId, quizId)
    ).rejects.toMatchObject({
      name: 'NotFoundError',
    })

    quizRepo.findById.mockResolvedValueOnce(
      createQuizEntity({
        _id: new ObjectId(quizId),
        isPublic: false,
        allowedUsers: [],
        user: new ObjectId(),
      })
    )
    await expect(
      service.createResult([], userId, quizId)
    ).rejects.toMatchObject({ name: 'PermissionError' })
  })

  it('throws invariant errors for dangling result references', async () => {
    const quizId = new ObjectId()
    const ownerId = new ObjectId()
    const userId = new ObjectId()
    const result = createResultEntity({
      quiz: quizId,
      quizOwner: ownerId,
      user: userId,
    })

    resultRepo.findPageByUserId.mockResolvedValueOnce(pageOf([result]))
    userRepo.getUsernames
      .mockResolvedValueOnce(['owner'])
      .mockResolvedValueOnce(['student'])
    quizRepo.findById.mockResolvedValueOnce(null)

    await expect(
      service.getAllResultsByUserAsListing(userId.toString(), userId.toString())
    ).rejects.toMatchObject({
      name: 'ServiceInvariantError',
    })
  })

  it('returns validation errors for expired quiz, duplicate response, and mismatched answer length', async () => {
    const userId = new ObjectId()
    const quizId = new ObjectId()

    const expiredQuiz = createQuizEntity({
      _id: quizId,
      user: userId,
      expiration: new Date(Date.now() - 60_000).toISOString(),
      allowMultipleResponses: true,
      questions: [createQuestion()],
    })
    quizRepo.findById.mockResolvedValueOnce(expiredQuiz)

    const [expiredId, expiredErrors] = await service.createResult(
      [{ type: 'MultipleChoice', choice: 0 }],
      userId.toString(),
      quizId.toString()
    )
    expect(expiredId).toBeNull()
    expect(expiredErrors[0].field).toEqual('expiration')

    const duplicateResultId = new ObjectId()
    const duplicateQuiz = createQuizEntity({
      _id: quizId,
      user: userId,
      allowMultipleResponses: false,
      expiration: new Date(Date.now() + 60_000).toISOString(),
      questions: [createQuestion()],
    })
    quizRepo.findById.mockResolvedValueOnce(duplicateQuiz)
    resultRepo.findByUserAndQuizId.mockResolvedValueOnce(
      createResultEntity({ _id: duplicateResultId, user: userId, quiz: quizId })
    )

    const [duplicateId, duplicateErrors] = await service.createResult(
      [{ type: 'MultipleChoice', choice: 0 }],
      userId.toString(),
      quizId.toString()
    )
    expect(duplicateId).toBeNull()
    expect(duplicateErrors).toEqual([
      {
        message: 'You already responded to this quiz.',
      },
    ])

    const lengthMismatchQuiz = createQuizEntity({
      _id: quizId,
      user: userId,
      allowMultipleResponses: true,
      expiration: new Date(Date.now() + 60_000).toISOString(),
      questions: [createQuestion(), createQuestion()],
    })
    quizRepo.findById.mockResolvedValueOnce(lengthMismatchQuiz)

    const [mismatchId, mismatchErrors] = await service.createResult(
      [{ type: 'MultipleChoice', choice: 0 }],
      userId.toString(),
      quizId.toString()
    )
    expect(mismatchId).toBeNull()
    expect(mismatchErrors[0]).toMatchObject({
      field: 'answers',
      expected: 2,
      value: 1,
    })
  })

  it('grades and persists result for valid answers', async () => {
    const userId = new ObjectId()
    const quizId = new ObjectId()
    const ownerId = new ObjectId()
    const newResultId = new ObjectId()

    const quiz = createQuizEntity({
      _id: quizId,
      user: ownerId,
      expiration: new Date(Date.now() + 60_000).toISOString(),
      showCorrectAnswers: true,
      allowMultipleResponses: true,
      questions: [createQuestion()],
    })

    quizRepo.findById.mockResolvedValue(quiz)
    resultRepo.insert.mockResolvedValue(newResultId)

    const answers: Answer[] = [{ type: 'MultipleChoice', choice: 0 }]

    const [resultId, errors] = await service.createResult(
      answers,
      userId.toString(),
      quizId.toString()
    )

    expect(resultId).toEqual(newResultId)
    expect(errors).toEqual([])
    expect(resultRepo.insert).toHaveBeenCalledTimes(1)
  })
})
