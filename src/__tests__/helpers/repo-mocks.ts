import { IQuizRepository } from 'repositories/quiz'
import { IResultRepository } from 'repositories/result'
import { IUserRepository } from 'repositories/user'

export type QuizRepoMock = jest.Mocked<IQuizRepository>
export type ResultRepoMock = jest.Mocked<IResultRepository>
export type UserRepoMock = jest.Mocked<IUserRepository>

export function createQuizRepoMock(): QuizRepoMock {
  return {
    findById: jest.fn(),
    insert: jest.fn(),
    update: jest.fn(),
    delete: jest.fn(),
    addResult: jest.fn(),
    findByUserId: jest.fn(),
    deleteByUserId: jest.fn(),
    removeResult: jest.fn(),
  }
}

export function createResultRepoMock(): ResultRepoMock {
  return {
    findById: jest.fn(),
    insert: jest.fn(),
    delete: jest.fn(),
    findByUserAndQuizId: jest.fn(),
    findAllByQuizId: jest.fn(),
    findByUserId: jest.fn(),
    deleteByUserId: jest.fn(),
    deleteByQuizId: jest.fn(),
    deleteIfQuizIdIn: jest.fn(),
  }
}

export function createUserRepoMock(): UserRepoMock {
  return {
    findById: jest.fn(),
    insert: jest.fn(),
    delete: jest.fn(),
    getUsernames: jest.fn(),
    getUserIds: jest.fn(),
    addQuiz: jest.fn(),
    removeQuiz: jest.fn(),
    addResult: jest.fn(),
    removeResult: jest.fn(),
    findByEmail: jest.fn(),
    findByUsername: jest.fn(),
    updateEmail: jest.fn(),
    updatePassword: jest.fn(),
  }
}