import fs from 'fs'
import path from 'path'
import prettier from 'prettier'

import { SUPPORTED_VERSIONS } from 'api/api-router'
import { documentPath, openApiYaml } from 'api/openapi/document'

/**
 * Writes the OpenAPI document of each supported API version to `openapi/`, formatted
 * as `npm run format` would leave it.
 */
async function main() {
  for (const version of SUPPORTED_VERSIONS) {
    const file = path.resolve(documentPath(version))
    const options = await prettier.resolveConfig(file)
    const yaml = await prettier.format(openApiYaml(version), {
      ...options,
      filepath: file,
    })
    fs.writeFileSync(file, yaml)
    console.log(`Wrote ${path.relative(process.cwd(), file)}`)
  }
}

main().catch((err) => {
  console.error(err)
  process.exit(1)
})
