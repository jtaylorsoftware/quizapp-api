import { body } from 'express-validator'
import { Answer } from 'domain/results/answertypes'
import { RequestBody } from 'api/middleware/validation/request-body'

export function answerIsValid(answer: RequestBody<Answer>): boolean {
  if (!(answer instanceof Object)) {
    throw Error('Invalid answer value')
  }

  // Allow undefined, in which case assume MC
  answer.type = answer.type ?? 'MultipleChoice'

  switch (answer.type) {
    case 'FillIn':
      if (answer.answer == null || answer.answer.length === 0) {
        throw Error('Answer text must not be empty')
      }
      return true
    case 'MultipleChoice':
      if (!Number.isInteger(answer.choice) || answer.choice! < 0) {
        throw Error('Answer choice must be a number')
      }
      return true
  }
}

export function answersAreValid(answers?: RequestBody<Answer>[]) {
  if (!(answers instanceof Array)) {
    throw Error('Answers must be an array')
  }

  if (answers.length == 0) {
    throw Error('Answers must have at least one value')
  }

  return answers.every(answerIsValid)
}
export const checkAnswers = body('answers').isArray().custom(answersAreValid)
