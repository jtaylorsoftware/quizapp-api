import type { Config } from 'jest'

/**
 * Jest config for the quiznow CDK template tests in test/. Separate from the
 * API's own jest configs at the repo root, which ignore infra/.
 */
const config: Config = {
  testEnvironment: 'node',
  roots: ['<rootDir>/test'],
  testMatch: ['**/*.test.ts'],
  transform: {
    '^.+\\.tsx?$': 'ts-jest',
  },
  setupFilesAfterEnv: ['aws-cdk-lib/testhelpers/jest-autoclean'],
}

export default config
