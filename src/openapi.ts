import { Express } from 'express'
import swaggerUi from 'swagger-ui-express'
import YAML from 'yaml'
import fs from 'fs'

export type OpenApiDocument = {
  /** Shown in the Swagger UI spec selector and used in the raw document URL. */
  name: string
  documentPath: string
}

export type OpenApiConfig = {
  /** Swagger UI mount path. Raw documents are at `<path>/<name>.json`. */
  path: string
  documents: OpenApiDocument[]
  /** Name of the document the UI opens by default. Defaults to the last one. */
  primary?: string
}

/**
 * Serves each OpenAPI document as JSON at `<path>/<name>.json`, and a Swagger
 * UI at `<path>` with a selector to switch between them.
 */
export function serveOpenApi(app: Express, openApi: OpenApiConfig) {
  const urls: { name: string; url: string }[] = []
  for (const { name, documentPath } of openApi.documents) {
    try {
      const document = YAML.parse(fs.readFileSync(documentPath, 'utf8'))
      const url = `${openApi.path}/${name}.json`
      app.get(url, (_req, res) => res.json(document))
      urls.push({ name, url })
    } catch (err) {
      console.error(`Could not open OpenAPI document ${documentPath}: `, err)
    }
  }

  if (urls.length === 0) {
    return
  }

  app.use(
    openApi.path,
    swaggerUi.serve,
    swaggerUi.setup(undefined, {
      explorer: true,
      swaggerOptions: {
        urls,
        'urls.primaryName': openApi.primary ?? urls[urls.length - 1].name,
      },
    })
  )
}
