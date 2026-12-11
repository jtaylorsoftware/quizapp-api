import { Payload } from 'application/common/auth'

declare global {
  namespace Express {
    export interface Request {
      user?: Payload
      /** API version the request was routed through, e.g. 3 for /api/v3. */
      apiVersion?: number
    }
  }
}
