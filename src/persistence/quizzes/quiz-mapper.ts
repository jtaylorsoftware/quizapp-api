import { WithId } from 'mongodb'
import Quiz from 'domain/quizzes/quiz'
import Saved from 'domain/common/saved'
import QuizModel from './quiz-model'
import { toObjectId, toObjectIds } from 'persistence/common/objectid'
import IMapper from 'persistence/common/mapper'

/**
 * Converts between {@link Quiz} and the {@link QuizModel} that stores it.
 */
export default class QuizMapper implements IMapper<Quiz, QuizModel> {
  fromEntity(doc: WithId<QuizModel>): Saved<Quiz> {
    return {
      id: doc._id.toHexString(),
      createdAt: doc.createdAt,
      updatedAt: doc.updatedAt,
      user: doc.user.toHexString(),
      title: doc.title,
      expiration: doc.expiration,
      isPublic: doc.isPublic,
      questions: doc.questions,
      allowedUsers: doc.allowedUsers.map((id) => id.toHexString()),
      showCorrectAnswers: doc.showCorrectAnswers,
      allowMultipleResponses: doc.allowMultipleResponses,
      publishResults: doc.publishResults,
    }
  }

  toEntity(data: Quiz): QuizModel {
    return new QuizModel(
      toObjectId(data.user),
      data.title,
      data.expiration,
      data.isPublic,
      [...data.questions],
      toObjectIds(data.allowedUsers),
      data.showCorrectAnswers,
      data.allowMultipleResponses,
      data.publishResults
    )
  }

  toUpdate(data: Partial<Quiz>): Partial<QuizModel> {
    const {
      id: _ignoredId,
      createdAt: _ignoredCreatedAt,
      updatedAt: _ignoredUpdatedAt,
      user,
      questions,
      allowedUsers,
      ...rest
    } = data
    return {
      ...rest,
      ...(user != null && { user: toObjectId(user) }),
      ...(questions != null && { questions: [...questions] }),
      ...(allowedUsers != null && { allowedUsers: toObjectIds(allowedUsers) }),
    }
  }
}
