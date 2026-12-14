import { WithId } from 'mongodb'
import Result from 'domain/results/result'
import Saved from 'domain/common/saved'
import ResultModel from './result-model'
import { toObjectId } from 'persistence/common/objectid'
import IMapper from 'persistence/common/mapper'

/**
 * Converts between {@link Result} and the {@link ResultModel} that stores it.
 */
export default class ResultMapper implements IMapper<Result, ResultModel> {
  fromEntity(doc: WithId<ResultModel>): Saved<Result> {
    return {
      id: doc._id.toHexString(),
      createdAt: doc.createdAt,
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
      createdAt: _ignoredCreatedAt,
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
