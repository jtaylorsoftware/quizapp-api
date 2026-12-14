import { ObjectId } from 'mongodb'
import { createId, createQuestion } from '@test-helpers/factories'
import QuizMapper from './quiz-mapper'

describe('QuizMapper', () => {
  const mapper = new QuizMapper()

  describe('toUpdate', () => {
    it('leaves out id and timestamps', () => {
      const update = mapper.toUpdate({
        id: createId(),
        createdAt: new Date(),
        updatedAt: new Date(),
        title: 'New title',
      })

      expect(update).toEqual({ title: 'New title' })
    })

    it('converts user ids to ObjectIds and copies questions', () => {
      const user = createId()
      const allowed = createId()
      const questions = [createQuestion()]

      const update = mapper.toUpdate({
        user,
        allowedUsers: [allowed],
        questions,
      })

      expect(update.user).toEqual(new ObjectId(user))
      expect(update.allowedUsers).toEqual([new ObjectId(allowed)])
      expect(update.questions).toEqual(questions)
      expect(update.questions).not.toBe(questions)
    })

    it('leaves out fields that are not given', () => {
      expect(mapper.toUpdate({})).toEqual({})
    })
  })
})
