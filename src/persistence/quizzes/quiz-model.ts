import { ObjectId } from 'mongodb'
import Model from 'persistence/common/model'
import { Question } from 'domain/quizzes/questiontypes'

/**
 * Represents a stored quiz document.
 */
export default class Quiz extends Model {
  /** When the document was last changed; repositories set it on every update. */
  updatedAt: Date

  /**
   * Creates a new Quiz instance.
   * @param user ID of owner
   * @param title Title of quiz
   * @param expiration When the quiz stops accepting answers
   * @param isPublic Can anyone with link view quiz
   * @param questions Array of questions
   * @param allowedUsers IDs of users allowed to take a private quiz
   * @param showCorrectAnswers Should results contain the correct answers
   * @param allowMultipleResponses Should multiple responses be used
   * @param publishResults Should results be accessible to users
   */
  constructor(
    public user: ObjectId,
    public title: string,
    public expiration: Date,
    public isPublic: boolean = true,
    public questions: Question[] = [],
    public allowedUsers: ObjectId[] = [],
    public showCorrectAnswers: boolean = true, // TODO - in validation and client allow user to toggle
    public allowMultipleResponses: boolean = false, // TODO - in validation and client allow user to toggle
    public publishResults: boolean = false
  ) {
    super()
    this.updatedAt = this.createdAt
    this.user = ObjectId.isValid(user) ? user : new ObjectId()
  }
}
