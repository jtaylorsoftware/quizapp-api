import { type RequestHandler, Router, RouterOptions } from 'express'
import { DisableInjection, Inject } from './injection'
import { Route } from './route'

export interface ControllerConfig {
  root?: string
  routerOptions?: RouterOptions
}

export interface ControllerBase {
  readonly router: Router
  readonly config?: ControllerConfig
  readonly onInit?: Function
  readonly routes: Route[]
  readonly bindRoutes: (instance: ControllerBase) => void
}

/**
 * Decorates a controller class so it gets its own router, route registry,
 * and bind helper.
 */
export default function Controller(config?: ControllerConfig) {
  return function <T extends { new (...args: any[]): {} }>(constructor: T) {
    const existingRoutes = ((constructor as any).prototype?.routes ??
      []) as Route[]

    class _ControllerInternal extends constructor implements ControllerBase {
      router = Router(config?.routerOptions)
      config = config
      declare readonly routes: Route[]
      declare readonly bindRoutes: (instance: ControllerBase) => void
    }

    Object.defineProperty(_ControllerInternal.prototype, 'routes', {
      value: [...existingRoutes],
    })
    Object.defineProperty(_ControllerInternal.prototype, 'bindRoutes', {
      value: function <T extends _ControllerInternal>(instance: T) {
        instance.routes.forEach((route: Route) => {
          const boundCallbacks = route.callbacks.map((cb) =>
            cb.bind(instance)
          ) as RequestHandler[]

          instance.router.route(route.url)[route.method](...boundCallbacks)
        })
      },
    })
    Inject(_ControllerInternal)
    return DisableInjection(_ControllerInternal)
  }
}
