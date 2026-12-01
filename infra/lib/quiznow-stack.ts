import * as path from 'path'
import {
  Annotations,
  CfnParameter,
  Duration,
  Stack,
  StackProps,
  Tags,
} from 'aws-cdk-lib'
import * as cloudfront from 'aws-cdk-lib/aws-cloudfront'
import * as origins from 'aws-cdk-lib/aws-cloudfront-origins'
import * as ecs from 'aws-cdk-lib/aws-ecs'
import * as iam from 'aws-cdk-lib/aws-iam'
import * as route53 from 'aws-cdk-lib/aws-route53'
import * as targets from 'aws-cdk-lib/aws-route53-targets'
import * as s3 from 'aws-cdk-lib/aws-s3'
import * as secretsmanager from 'aws-cdk-lib/aws-secretsmanager'
import { Construct } from 'constructs'
import { QuizNowConfig } from './config'
import { EcsWebService } from './platform-client/ecs-web-service'
import { EnvName } from './platform-client/environments'
import {
  importPlatform,
  PlatformHandles,
} from './platform-client/import-platform'

/** Image repository for the API; CI pushes `<repo>:<semver>` on release tags. */
const API_IMAGE_REPOSITORY = 'ghcr.io/jtaylorsoftware/quizapp-api'
const API_CONTAINER_NAME = 'QuizAppApi'
const API_PORT = 8080

/** Props for {@link QuizNowStack}. */
export interface QuizNowStackProps extends StackProps {
  /** Platform environment to deploy onto. */
  readonly envName: EnvName
  /** quiznow settings for that environment. */
  readonly config: QuizNowConfig
}

/**
 * Everything quiznow needs on top of the shared jtaylorsoftware platform, for one
 * environment (`quiznow-dev` / `quiznow-prod`).
 *
 * - Always: the quizapp-api ECS service, with its own target group and
 *   host-header rule on the platform's shared listener.
 * - Behind CloudFront (prod): the quiznow distribution (S3 frontend + `/api/*`
 *   to the API through the platform's VPC origin), the frontend bucket policy,
 *   and A/AAAA records.
 * - Direct ingress (dev): just an A record pointing at the platform's ALB.
 *
 * Platform values come from SSM through `platform-client/` (copied from the
 * platform repo), so this stack never edits the platform.
 */
export class QuizNowStack extends Stack {
  /** The API service, exposed so later resources (queues, SES) can grant to its task role. */
  public readonly api: EcsWebService

  constructor(scope: Construct, id: string, props: QuizNowStackProps) {
    super(scope, id, props)

    const { config } = props
    const platform = importPlatform(this, props.envName)

    // Resolved at deploy time. `cdk deploy` without `--parameters` reuses the
    // previous value, so infra-only deploys never change the running image.
    // A context value or env var would silently fall back to a default instead.
    const imageTag = new CfnParameter(this, 'ImageTag', {
      type: 'String',
      default: config.initialImageTag,
      description: `${API_IMAGE_REPOSITORY} tag to run. Omit on deploy to keep the current one.`,
    })

    const appSecrets = secretsmanager.Secret.fromSecretNameV2(
      this,
      'AppSecrets',
      config.secretName
    )

    this.api = new EcsWebService(this, 'Api', {
      platform,
      image: ecs.ContainerImage.fromRegistry(
        `${API_IMAGE_REPOSITORY}:${imageTag.valueAsString}`
      ),
      containerName: API_CONTAINER_NAME,
      containerPort: API_PORT,
      memoryReservationMiB: 256,
      logStreamPrefix: 'quizapp-api',
      environment: { ALLOWED_ORIGIN: config.allowedOrigin },
      secrets: {
        JWT_SECRET: ecs.Secret.fromSecretsManager(appSecrets, 'JWT_SECRET'),
        DB_URL: ecs.Secret.fromSecretsManager(appSecrets, 'DB_URL'),
      },
      containerHealthCheck: {
        command: [
          'CMD-SHELL',
          `wget -qO- http://localhost:${API_PORT}/healthcheck || exit 1`,
        ],
        interval: Duration.seconds(30),
        retries: 3,
        startPeriod: Duration.seconds(30),
        timeout: Duration.seconds(10),
      },
      healthCheckPath: '/healthcheck',
      desiredCount: config.desiredCount,
      minHealthyPercent: config.minHealthyPercent,
      maxHealthyPercent: config.maxHealthyPercent,
      hostHeaders: [config.domainName],
      priority: config.listenerPriority,
      deregistrationDelay: config.deregistrationDelay,
    })

    if (platform.ingress === 'direct') {
      // Dev: browsers reach the internet-facing ALB directly. IPv4 only, so no AAAA.
      new route53.ARecord(this, 'AliasRecord', {
        zone: platform.hostedZone,
        recordName: config.domainName,
        target: route53.RecordTarget.fromAlias(
          new targets.LoadBalancerTarget(platform.loadBalancer)
        ),
      })
    } else {
      this.addCloudFront(platform, config)
    }

    Tags.of(this).add('project', 'quiznow')
    Tags.of(this).add('environment', props.envName)
  }

  /** Distribution, frontend bucket policy and DNS for `cloudfront` ingress. */
  private addCloudFront(platform: PlatformHandles, config: QuizNowConfig) {
    if (!platform.vpcOrigin || !platform.cloudfrontCertificate) {
      throw new Error(
        'cloudfront ingress requires the platform VPC origin and cert'
      )
    }

    const apiBehavior: cloudfront.BehaviorOptions = {
      // Port and protocol (HTTP :80) are set on the platform's VPC origin itself.
      // An imported VPC origin has no default domain, so name the internal ALB.
      origin: origins.VpcOrigin.withVpcOrigin(platform.vpcOrigin, {
        domainName: platform.loadBalancer.loadBalancerDnsName,
      }),
      viewerProtocolPolicy: cloudfront.ViewerProtocolPolicy.REDIRECT_TO_HTTPS,
      allowedMethods: cloudfront.AllowedMethods.ALLOW_ALL,
      cachePolicy: cloudfront.CachePolicy.CACHING_DISABLED,
      // Required: forwards the viewer's Host header, which the ALB rule matches on.
      // Without it the ALB sees the origin's hostname and returns "Host not configured".
      originRequestPolicy: cloudfront.OriginRequestPolicy.ALL_VIEWER,
      compress: true,
    }

    let frontendBucket: s3.IBucket | undefined
    let defaultBehavior = apiBehavior
    if (config.frontendBucketName) {
      // The bucket is owned outside this stack; quizapp-web CI uploads to it.
      frontendBucket = s3.Bucket.fromBucketName(
        this,
        'FrontendBucket',
        config.frontendBucketName
      )
      const spaRewrite = new cloudfront.Function(this, 'SpaRewrite', {
        code: cloudfront.FunctionCode.fromFile({
          filePath: path.join(__dirname, 'functions', 'spa-rewrite.js'),
        }),
        runtime: cloudfront.FunctionRuntime.JS_2_0,
        comment: 'Rewrite non-asset paths to / so the SPA router handles them',
      })
      defaultBehavior = {
        origin: origins.S3BucketOrigin.withOriginAccessControl(frontendBucket),
        viewerProtocolPolicy: cloudfront.ViewerProtocolPolicy.REDIRECT_TO_HTTPS,
        allowedMethods: cloudfront.AllowedMethods.ALLOW_GET_HEAD,
        cachePolicy: cloudfront.CachePolicy.CACHING_OPTIMIZED,
        compress: true,
        functionAssociations: [
          {
            function: spaRewrite,
            eventType: cloudfront.FunctionEventType.VIEWER_REQUEST,
          },
        ],
      }
    }

    // Settings mirror the hand-made distribution this replaces.
    const distribution = new cloudfront.Distribution(this, 'Distribution', {
      comment: `quiznow ${config.domainName}`,
      domainNames: [config.domainName],
      certificate: platform.cloudfrontCertificate,
      minimumProtocolVersion: cloudfront.SecurityPolicyProtocol.TLS_V1_2_2021,
      httpVersion: cloudfront.HttpVersion.HTTP2,
      enableIpv6: true,
      priceClass: cloudfront.PriceClass.PRICE_CLASS_ALL,
      defaultBehavior,
      // Only with the S3 frontend: the SPA rewrite sends deep links to `/`, and
      // this turns `/` into index.html. With the API as default, `/` must reach the API.
      defaultRootObject: frontendBucket ? 'index.html' : undefined,
      additionalBehaviors: frontendBucket
        ? { '/api/*': apiBehavior }
        : undefined,
    })

    if (frontendBucket) {
      // CDK can't add the OAC grant to an imported bucket, so own the policy here.
      // CloudFormation won't take over an existing bucket policy: the bucket must
      // have none when this stack first creates it (delete the old one first).
      Annotations.of(distribution).acknowledgeWarning(
        '@aws-cdk/aws-cloudfront-origins:updateImportedBucketPolicyOac',
        'The frontend bucket policy is managed explicitly by FrontendBucketPolicy'
      )
      const policy = new s3.BucketPolicy(this, 'FrontendBucketPolicy', {
        bucket: frontendBucket,
      })
      policy.document.addStatements(
        new iam.PolicyStatement({
          sid: 'AllowCloudFrontServicePrincipal',
          actions: ['s3:GetObject'],
          resources: [frontendBucket.arnForObjects('*')],
          principals: [new iam.ServicePrincipal('cloudfront.amazonaws.com')],
          conditions: {
            StringEquals: { 'AWS:SourceArn': distribution.distributionArn },
          },
        })
      )
    }

    const target = route53.RecordTarget.fromAlias(
      new targets.CloudFrontTarget(distribution)
    )
    new route53.ARecord(this, 'AliasRecord', {
      zone: platform.hostedZone,
      recordName: config.domainName,
      target,
    })
    new route53.AaaaRecord(this, 'AliasRecordIpv6', {
      zone: platform.hostedZone,
      recordName: config.domainName,
      target,
    })
  }
}
