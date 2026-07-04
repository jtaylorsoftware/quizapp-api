import { type RequestHandler } from 'express'
export { Request, Response, NextFunction } from 'express'

export type HttpMethod = 'get' | 'post' | 'put' | 'head' | 'delete' | 'all'

export interface Route {
  method: HttpMethod
  url: string
  callbacks: RequestHandler[]
}

/**
 * Ensures a prototype has a local route registry and returns it.
 * Route decorators rely on this to accumulate handlers before the class decorator runs.
 */
function getOrCreateRoutes(target: object): Route[] {
  if (!Object.prototype.hasOwnProperty.call(target, 'routes')) {
    Object.defineProperty(target, 'routes', {
      value: new Array<Route>(),
    })
  }
  return (target as { routes: Route[] }).routes
}

/**
 * Builds a method decorator that records route metadata for later binding.
 */
function registerRoute(
  method: HttpMethod,
  url: string,
  before?: RequestHandler[],
  after?: RequestHandler[]
): MethodDecorator {
  return function <T>(
    target: any,
    propertyKey: string | symbol,
    descriptor: TypedPropertyDescriptor<T>
  ) {
    if (descriptor.value == null) {
      throw new TypeError(
        `Route decorator used on non-callable member ${String(propertyKey)}.`
      )
    }

    const routes = getOrCreateRoutes(target)

    routes.push({
      method,
      url,
      callbacks: [
        ...(before ?? []),
        descriptor.value as RequestHandler,
        ...(after ?? []),
      ],
    })
  } as MethodDecorator
}

/** Register a GET route on the decorated controller method. */
export function Get(
  url: string,
  before?: RequestHandler[],
  after?: RequestHandler[]
) {
  return registerRoute('get', url, before, after)
}

/** Register a POST route on the decorated controller method. */
export function Post(
  url: string,
  before?: RequestHandler[],
  after?: RequestHandler[]
) {
  return registerRoute('post', url, before, after)
}

/** Register a PUT route on the decorated controller method. */
export function Put(
  url: string,
  before?: RequestHandler[],
  after?: RequestHandler[]
) {
  return registerRoute('put', url, before, after)
}

/** Register a HEAD route on the decorated controller method. */
export function Head(
  url: string,
  before?: RequestHandler[],
  after?: RequestHandler[]
) {
  return registerRoute('head', url, before, after)
}

/** Register a DELETE route on the decorated controller method. */
export function Delete(
  url: string,
  before?: RequestHandler[],
  after?: RequestHandler[]
) {
  return registerRoute('delete', url, before, after)
}

/** Register a route for any HTTP method on the decorated controller method. */
export function All(
  url: string,
  before?: RequestHandler[],
  after?: RequestHandler[]
) {
  return registerRoute('all', url, before, after)
}
