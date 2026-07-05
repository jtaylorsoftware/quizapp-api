import express, { Express, type RequestHandler } from 'express'
import helmet, { HelmetOptions } from 'helmet'
import { Inject, DisableInjection } from './injection'
import { Route } from './route'
import cors, { CorsOptions, CorsOptionsDelegate } from 'cors'
import swaggerUi from 'swagger-ui-express'
import YAML from 'yaml'
import fs from 'fs'
import { formatErrorResponse } from 'errors/response'

export type OpenApiConfig = {
  path: string
  documentPath: string
}

export interface ApplicationConfig {
  name?: string
  helmetOptions?: Readonly<HelmetOptions>
  corsConfig?: CorsOptions | CorsOptionsDelegate
  openApi?: OpenApiConfig
}

export interface ApplicationBase {
  readonly ex: Express
  readonly config?: ApplicationConfig
  readonly onInit?: Function
  readonly routes: Route[]
  readonly bindRoutes: (instance: ApplicationBase) => void
}

/**
 * Designates a class as the Express application root.
 */
export default function Application(config?: ApplicationConfig) {
  return function <T extends { new (...args: any[]): {} }>(constructor: T) {
    class _ApplicationInternal extends constructor implements ApplicationBase {
      ex = express()
      config = config
      declare readonly routes: Route[]
      declare readonly bindRoutes: (instance: ApplicationBase) => void

      constructor(...args: any[]) {
        super(...args)

        this.ex.use(helmet(config?.helmetOptions))
        this.ex.use(cors(config?.corsConfig))
        this.ex.use(express.json())

        if (config?.openApi != null) {
          try {
            const document = YAML.parse(
              fs.readFileSync(config.openApi.documentPath, 'utf8')
            )
            this.ex.use(
              config.openApi.path,
              swaggerUi.serve,
              swaggerUi.setup(document)
            )
          } catch (err) {
            console.error(
              `Could not open OpenAPI document ${config.openApi.documentPath}: `,
              err
            )
          }
        }

        // @ts-ignore
        this.ex.use((error, req, res, next) => {
          // noinspection SuspiciousTypeOfGuard
          if (error instanceof SyntaxError) {
            res
              .status(400)
              .json(formatErrorResponse([{ message: 'Invalid JSON format' }]))
          } else {
            return next()
          }
        })
      }
    }

    Object.defineProperty(_ApplicationInternal.prototype, 'routes', {
      value: new Array<Route>(),
    })
    Object.defineProperty(_ApplicationInternal.prototype, 'bindRoutes', {
      value: function <T extends _ApplicationInternal>(instance: T) {
        instance.routes.forEach((route: Route) => {
          const boundCallbacks = route.callbacks.map((cb) =>
            cb.bind(instance)
          ) as RequestHandler[]

          instance.ex.route(route.url)[route.method](...boundCallbacks)
        })
      },
    })

    Inject(_ApplicationInternal)
    return DisableInjection(_ApplicationInternal)
  }
}
