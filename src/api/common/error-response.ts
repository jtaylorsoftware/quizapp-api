import { ValidationError } from 'application/common/errors'

type SerializedError = {
  field: string | null
  message: string
  value: any | null
  index?: number
  expected?: any
}

export function serializeError(error: ValidationError): SerializedError {
  const serialized: SerializedError = {
    field: error.field ?? null,
    message: error.message ?? 'Request could not be processed',
    value: error.value === undefined ? null : error.value,
  }

  if (error.index !== undefined) {
    serialized.index = error.index
  }

  if (error.expected !== undefined) {
    serialized.expected = error.expected
  }

  return serialized
}

export function formatErrorResponse(errors: readonly ValidationError[]) {
  return {
    errors: errors.map(serializeError),
  }
}
