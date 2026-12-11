export class InvalidIdError extends Error {
  constructor() {
    super()
    this.name = this.constructor.name
  }
}
