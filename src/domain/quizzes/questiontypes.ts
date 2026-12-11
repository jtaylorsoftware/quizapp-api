export interface MultipleChoiceAnswer {
  text: string
}

export type FillInAnswer = string

export type Answer = MultipleChoiceAnswer | FillInAnswer

export type FillInType = 'FillIn'
export type MultipleChoiceType = 'MultipleChoice'
export type QuestionType = FillInType | MultipleChoiceType

export interface MultipleChoiceQuestion {
  readonly type: 'MultipleChoice'

  // The accompanying text that describes the problem a Question wants to be answered.
  readonly text: string

  // The index of the correct answer.
  readonly correctAnswer: number

  // All the possible choices
  readonly answers: MultipleChoiceAnswer[]
}

export interface FillInQuestion {
  readonly type: 'FillIn'

  // The accompanying text that describes the problem a Question wants to be answered.
  readonly text: string

  // The expected answer text
  readonly correctAnswer: FillInAnswer
}

export type Question = FillInQuestion | MultipleChoiceQuestion
