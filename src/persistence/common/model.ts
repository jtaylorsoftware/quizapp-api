import { ObjectId } from 'mongodb'

export default abstract class Model {
  _id?: ObjectId
  createdAt: Date
  protected constructor() {
    this.createdAt = new Date()
  }
}
