export class InvalidObjectIdError extends Error {
  constructor() {
    super()
    this.name = this.constructor.name
  }
}
