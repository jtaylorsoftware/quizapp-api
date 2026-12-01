#!/usr/bin/env node
import * as cdk from 'aws-cdk-lib'
import { QUIZNOW_CONFIG } from '../lib/config'
import { ENV_NAMES, REGION } from '../lib/platform-client/environments'
import { QuizNowStack } from '../lib/quiznow-stack'

/**
 * CDK app for quiznow's infrastructure: `quiznow-dev` and `quiznow-prod`, one per
 * platform environment.
 *
 * Always deploy one by name; the platform stack for that environment must
 * already exist. The image tag is a stack parameter:
 *
 *   npx cdk deploy quiznow-prod --parameters ImageTag=3.2.0   # new image
 *   npx cdk deploy quiznow-prod                               # keep current image
 */
const app = new cdk.App()

const deploymentEnv = {
  account: process.env.CDK_DEPLOY_ACCOUNT ?? process.env.CDK_DEFAULT_ACCOUNT,
  region: REGION,
}

for (const envName of ENV_NAMES) {
  new QuizNowStack(app, `quiznow-${envName}`, {
    env: deploymentEnv,
    envName,
    config: QUIZNOW_CONFIG[envName],
  })
}
