import { WithId } from 'mongodb'
import Result from 'domain/result'
import Saved from 'domain/saved'
import ResultModel from 'models/result'
import { toObjectId } from 'repositories/objectid'
import IMapper from './mapper'

/**
 * Converts between {@link Result} and the {@link ResultModel} that stores it.
 */
export default class ResultMapper implements IMapper<Result, ResultModel> {
  fromEntity(doc: WithId<ResultModel>): Saved<Result> {
    return {
      id: doc._id.toHexString(),
      date: doc.date,
      user: doc.user.toHexString(),
      quiz: doc.quiz.toHexString(),
      quizOwner: doc.quizOwner.toHexString(),
      answers: doc.answers,
      score: doc.score,
    }
  }

  toEntity(data: Result): ResultModel {
    return new ResultModel(
      toObjectId(data.user),
      toObjectId(data.quiz),
      toObjectId(data.quizOwner),
      data.answers && [...data.answers],
      data.score
    )
  }

  toUpdate(data: Partial<Result>): Partial<ResultModel> {
    const {
      id: _ignoredId,
      date: _ignoredDate,
      user,
      quiz,
      quizOwner,
      answers,
      ...rest
    } = data
    return {
      ...rest,
      ...(user != null && { user: toObjectId(user) }),
      ...(quiz != null && { quiz: toObjectId(quiz) }),
      ...(quizOwner != null && { quizOwner: toObjectId(quizOwner) }),
      ...(answers != null && { answers: [...answers] }),
    }
  }
}
