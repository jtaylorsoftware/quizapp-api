import { IQuizRepository } from 'domain/quizzes/quiz-repository'
import { IResultRepository } from 'domain/results/result-repository'
import { IUserRepository } from 'domain/users/user-repository'
import { Page } from 'domain/common/paging'

export type QuizRepoMock = jest.Mocked<IQuizRepository>
export type ResultRepoMock = jest.Mocked<IResultRepository>
export type UserRepoMock = jest.Mocked<IUserRepository>

export function createQuizRepoMock(): QuizRepoMock {
  return {
    findById: jest.fn(),
    insert: jest.fn(),
    update: jest.fn(),
    delete: jest.fn(),
    findByUserId: jest.fn(),
    findIdsByUserId: jest.fn(),
    findPageByUserId: jest.fn(),
    deleteByUserId: jest.fn(),
  }
}

export function createResultRepoMock(): ResultRepoMock {
  return {
    findById: jest.fn(),
    insert: jest.fn(),
    delete: jest.fn(),
    findByUserAndQuizId: jest.fn(),
    getResultCountForQuiz: jest.fn(),
    findAllByQuizId: jest.fn(),
    findIdsByQuizId: jest.fn(),
    findByUserId: jest.fn(),
    findIdsByUserId: jest.fn(),
    findPageByQuizId: jest.fn(),
    findPageByUserId: jest.fn(),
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
    findByEmail: jest.fn(),
    findByUsername: jest.fn(),
    updateEmail: jest.fn(),
    updatePassword: jest.fn(),
  }
}
/**
 * Wraps `items` in a single {@link Page} for mocking paged repository methods.
 */
export function pageOf<T>(items: T[]): Page<T> {
  return { items, total: items.length, page: 1, limit: 20 }
}
