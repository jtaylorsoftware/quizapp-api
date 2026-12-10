import { ObjectId } from 'mongodb'
import Quiz from 'domain/quiz'
import Result from 'domain/result'
import User from 'domain/user'
import { IdType } from 'domain/id'
import Saved from 'domain/saved'
import { MultipleChoiceQuestion } from 'models/questiontypes'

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
    date: new Date().toISOString(),
    user: createId(),
    title: 'Quiz',
    expiration: new Date(Date.now() + 60_000).toISOString(),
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
    date: new Date().toISOString(),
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
    date: new Date().toISOString(),
    username: 'alice',
    email: 'alice@example.com',
    password: 'hashed',
    role: 'teacher',
    ...overrides,
  }
}
