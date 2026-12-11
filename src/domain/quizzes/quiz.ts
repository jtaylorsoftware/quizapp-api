import moment from 'moment'
import { Question } from './questiontypes'
import { IdType } from 'domain/common/entity-id'

/**
 * Questions that a teacher sets for users to answer until it expires. Each set
 * of answers is graded into a {@link Result}.
 */
export default interface Quiz {
  /** Uniquely identifies the quiz; set once it is saved. */
  readonly id?: IdType
  /** When the quiz was created, as an ISO-8601 string; set once it is saved. */
  readonly date?: string
  /** ID of owner. */
  readonly user: IdType
  readonly title: string
  /** Expiration date of quiz (as ISO string). */
  readonly expiration: string
  /** Can anyone with link view quiz. */
  readonly isPublic: boolean
  /** The questions to answer, including their correct answers. */
  readonly questions: readonly Question[]
  /** IDs of users allowed to take a private quiz. */
  readonly allowedUsers: readonly IdType[]
  /** Should results contain the correct answers. */
  readonly showCorrectAnswers: boolean
  /** Can a user submit more than one result for the quiz. */
  readonly allowMultipleResponses: boolean
  /** Should results be accessible to users. */
  readonly publishResults: boolean
}

/**
 * Whether `expirationDateStr` is a valid date and time in the future.
 */
export function isValidExpiration(expirationDateStr: string) {
  return (
    moment(expirationDateStr).isValid() &&
    moment().diff(moment(expirationDateStr)) < 0
  )
}
