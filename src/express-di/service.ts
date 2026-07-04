import { Inject } from './injection'

export interface ServiceConfig {}

export interface ServiceBase {
  readonly config?: ServiceConfig
  readonly onInit?: Function
}

/**
 * Decorates a class as a service and attaches optional service configuration.
 * Services are injected by constructor identity like the rest of the container.
 */
export default function Service(config?: ServiceConfig) {
  return function <T extends { new (...args: any[]): {} }>(constructor: T) {
    class _ServiceInternal extends constructor implements ServiceBase {
      readonly config?: ServiceConfig = config
    }
    Inject(_ServiceInternal)
    return _ServiceInternal
  }
}
