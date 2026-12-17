import { RequestHandler, Router } from 'express'

/**
 * Records which API version the request was made against. Mounted once per
 * supported version in front of the shared resource routers.
 */
export function apiVersion(version: number): RequestHandler {
  return (req, _res, next) => {
    req.apiVersion = version
    next()
  }
}

/**
 * Picks a middleware chain by API version. Keys are the version that
 * introduced each chain; a request runs the chain with the highest version
 * that is not above its own, so a chain keeps serving later versions until a
 * newer one replaces it. A `null` chain removes the endpoint from its version
 * on. If no chain applies, the request continues to the next matching route
 * (usually a 404).
 *
 * Naming: unsuffixed handlers and DTOs are current. A `V<n>` suffix marks a
 * legacy one kept only for version n and older. When a new version breaks an
 * endpoint, rename its current handler to `V<last version it served>` and
 * give the new behavior the unsuffixed name.
 */
export function versioned(
  // Handlers may declare their own route params, body and query types
  chains: Record<number, RequestHandler<any, any, any, any>[] | null>
): RequestHandler {
  const routers = Object.entries(chains)
    .map(([version, chain]) => {
      let router: Router | null = null
      if (chain != null) {
        router = Router({ mergeParams: true })
        router.use(...chain)
      }
      return { version: Number(version), router }
    })
    .sort((a, b) => b.version - a.version)

  return (req, res, next) => {
    const requested = req.apiVersion
    const match =
      requested == null
        ? undefined
        : routers.find(({ version }) => version <= requested)
    if (match?.router == null) {
      return next()
    }
    return match.router(req, res, next)
  }
}
