import { ObjectId } from 'mongodb'
import Quiz from 'domain/quizzes/quiz'
import Result from 'domain/results/result'
import User from 'domain/users/user'
import { IdType } from 'domain/common/entity-id'
import Saved from 'domain/common/saved'
import { MultipleChoiceQuestion } from 'domain/quizzes/questiontypes'

/**
 * Creates a new unique id. It is a valid ObjectId hex string, so it is
 * accepted where services still check id format.
 */
export function createId(): IdType {
  return new ObjectId().toHexString()
}

export function createQuestion(): MultipleChoiceQuestion {
  return {
    type: 'MultipleChoice',
    text: 'Q1',
    correctAnswer: 0,
    answers: [{ text: 'A' }, { text: 'B' }],
  }
}

export function createQuiz(overrides: Partial<Quiz> = {}): Saved<Quiz> {
  return {
    id: createId(),
    createdAt: new Date(),
    updatedAt: new Date(),
    user: createId(),
    title: 'Quiz',
    expiration: new Date(Date.now() + 60_000),
    isPublic: true,
    questions: [createQuestion()],
    allowedUsers: [],
    showCorrectAnswers: true,
    allowMultipleResponses: false,
    publishResults: false,
    ...overrides,
  }
}

export function createResult(overrides: Partial<Result> = {}): Saved<Result> {
  return {
    id: createId(),
    createdAt: new Date(),
    user: createId(),
    quiz: createId(),
    quizOwner: createId(),
    answers: [],
    score: 1,
    ...overrides,
  }
}

export function createUser(overrides: Partial<User> = {}): Saved<User> {
  return {
    id: createId(),
    createdAt: new Date(),
    updatedAt: new Date(),
    username: 'alice',
    email: 'alice@example.com',
    password: 'hashed',
    role: 'teacher',
    ...overrides,
  }
}
