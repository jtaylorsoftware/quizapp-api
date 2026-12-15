import fs from 'fs'
import path from 'path'
import YAML from 'yaml'

import { SUPPORTED_VERSIONS } from 'api/api-router'
import { buildOpenApiDocument, documentPath } from 'api/openapi/document'

const projectRoot = path.resolve(__dirname, '../../..')

describe('OpenAPI documents', () => {
  it.each(SUPPORTED_VERSIONS)(
    'openapi-v%i.yaml matches the code (if not, run `npm run openapi`)',
    (version) => {
      const committed = YAML.parse(
        fs.readFileSync(path.join(projectRoot, documentPath(version)), 'utf8')
      )
      // Through JSON, as the YAML has no undefined values
      const generated = JSON.parse(
        JSON.stringify(buildOpenApiDocument(version))
      )
      expect(committed).toEqual(generated)
    }
  )

  it('documents /users/{id}/results only from v3', () => {
    expect(buildOpenApiDocument(2).paths).not.toHaveProperty([
      '/api/v2/users/{id}/results',
    ])
    expect(buildOpenApiDocument(3).paths).toHaveProperty([
      '/api/v3/users/{id}/results',
    ])
  })
})
