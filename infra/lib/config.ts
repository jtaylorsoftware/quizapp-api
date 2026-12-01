import { Duration } from 'aws-cdk-lib'
import { EnvName } from './platform-client/environments'

/** Settings for one quiznow environment. */
export interface QuizNowConfig {
  /** Public hostname; also the ALB host-header rule. Must be one label under the wildcard certs. */
  readonly domainName: string
  /** Listener rule priority on the shared listener; quiznow owns 100–199. */
  readonly listenerPriority: number
  /**
   * S3 bucket holding the built frontend (deployed by quizapp-web CI).
   * When set, CloudFront serves it as the default behavior. Only used behind CloudFront.
   * @default - API-only distribution
   */
  readonly frontendBucketName?: string
  /** Secrets Manager secret with `JWT_SECRET` and `DB_URL`. */
  readonly secretName: string
  /** Value of the API's `ALLOWED_ORIGIN` (CORS) env var. */
  readonly allowedOrigin: string
  /** Image tag for the stack's first deploy only; later deploys reuse or override `ImageTag`. */
  readonly initialImageTag: string
  /** Number of API tasks. */
  readonly desiredCount: number
  /** Lower bound on running tasks during a deployment, % of desired. */
  readonly minHealthyPercent: number
  /** Upper bound on running tasks during a deployment, % of desired. */
  readonly maxHealthyPercent: number
  /** How long the ALB drains a task before deregistering it. Short in dev for fast deploys. */
  readonly deregistrationDelay: Duration
}

/**
 * quiznow settings per platform environment.
 *
 * The running image tag is not set here. It's the stack's `ImageTag`
 * CloudFormation parameter, passed by CI on release; `initialImageTag` only
 * seeds a stack's very first deploy.
 */
export const QUIZNOW_CONFIG: Record<EnvName, QuizNowConfig> = {
  dev: {
    domainName: 'quiznow-dev.jtaylorsoftware.com',
    listenerPriority: 100,
    secretName: 'QuizappApiSecretsDev',
    allowedOrigin: '*',
    initialImageTag: '3.1.0',
    desiredCount: 1,
    minHealthyPercent: 100,
    maxHealthyPercent: 200,
    deregistrationDelay: Duration.seconds(5),
  },
  prod: {
    domainName: 'quiznow.jtaylorsoftware.com',
    listenerPriority: 100,
    frontendBucketName: 'quiznow.jtaylorsoftware.com',
    secretName: 'QuizappApiSecrets',
    allowedOrigin: 'https://quiznow.jtaylorsoftware.com',
    initialImageTag: '3.1.0',
    desiredCount: 2,
    minHealthyPercent: 50,
    maxHealthyPercent: 200,
    deregistrationDelay: Duration.seconds(30),
  },
}
