import { FillInType, MultipleChoiceType } from 'domain/quizzes/questiontypes'

// An ungraded answer to a FillInQuestion (sent in user request)
export interface FillInAnswer {
  readonly type: FillInType

  // The supplied answer text
  readonly answer: string
}

// An ungraded answer to a MultipleChoiceQuestion (sent in user request)
export interface MultipleChoiceAnswer {
  readonly type: MultipleChoiceType

  // The supplied index of the chosen answer
  readonly choice: number
}

export type Answer = MultipleChoiceAnswer | FillInAnswer

// A graded FillInAnswer (a Result response)
export interface FillInGradedAnswer {
  readonly type: FillInType

  // The supplied answer text
  readonly answer: string

  // The actual answer, may exclude to not send as part of Result
  readonly correctAnswer?: string

  // The actual answer, may exclude to not indicate if the Result is graded
  readonly isCorrect?: boolean
}

// A graded MultipleChoiceAnswer (a Result response)
export interface MultipleChoiceGradedAnswer {
  readonly type: MultipleChoiceType

  // The supplied index of the chosen answer
  readonly choice: number

  // The actual answer, may exclude to not send as part of Result
  readonly correctAnswer?: number

  // The actual answer, may exclude to not indicate if the Result is graded
  readonly isCorrect?: boolean
}

export type GradedAnswer = MultipleChoiceGradedAnswer | FillInGradedAnswer
