import { App } from 'aws-cdk-lib'
import { Match, Template } from 'aws-cdk-lib/assertions'
import { QUIZNOW_CONFIG } from '../lib/config'
import { EnvName, ENV_NAMES, REGION } from '../lib/platform-client/environments'
import { QuizNowStack } from '../lib/quiznow-stack'

/** Synthesizes the quiznow stack for one environment. */
function quiznowTemplate(envName: EnvName): Template {
  const app = new App()
  const stack = new QuizNowStack(app, `TestQuizNow-${envName}`, {
    env: { account: '111111111111', region: REGION },
    envName,
    config: QUIZNOW_CONFIG[envName],
  })
  return Template.fromStack(stack)
}

/** Managed CloudFront policy IDs the API behavior must use. */
const CACHING_DISABLED = '4135ea2d-6df8-44a3-9df3-4b5a84be39ad'
const ALL_VIEWER = '216adef6-5c7f-47e4-b989-5492eafa07d3'

// Guards the API service settings carried over from the old QuizAppServiceStack.
describe.each(ENV_NAMES)('QuizNowStack (%s): API service', (envName) => {
  const config = QUIZNOW_CONFIG[envName]
  const template = quiznowTemplate(envName)

  test('ImageTag parameter defaults to the initial tag', () => {
    template.hasParameter('ImageTag', {
      Type: 'String',
      Default: config.initialImageTag,
    })
  })

  test('container runs the API image at the ImageTag parameter with its health check and secrets', () => {
    template.hasResourceProperties('AWS::ECS::TaskDefinition', {
      ContainerDefinitions: Match.arrayWith([
        Match.objectLike({
          Name: 'QuizAppApi',
          Image: {
            'Fn::Join': [
              '',
              ['ghcr.io/jtaylorsoftware/quizapp-api:', { Ref: 'ImageTag' }],
            ],
          },
          MemoryReservation: 256,
          PortMappings: [
            Match.objectLike({ ContainerPort: 8080, Protocol: 'tcp' }),
          ],
          Environment: [
            { Name: 'ALLOWED_ORIGIN', Value: config.allowedOrigin },
          ],
          Secrets: Match.arrayWith([
            Match.objectLike({ Name: 'JWT_SECRET' }),
            Match.objectLike({ Name: 'DB_URL' }),
          ]),
          HealthCheck: Match.objectLike({
            Command: [
              'CMD-SHELL',
              'wget -qO- http://localhost:8080/healthcheck || exit 1',
            ],
            Interval: 30,
            Retries: 3,
            StartPeriod: 30,
            Timeout: 10,
          }),
        }),
      ]),
    })
  })

  test('service keeps the deployment settings and circuit breaker', () => {
    template.hasResourceProperties('AWS::ECS::Service', {
      DesiredCount: config.desiredCount,
      DeploymentConfiguration: Match.objectLike({
        MinimumHealthyPercent: config.minHealthyPercent,
        MaximumPercent: config.maxHealthyPercent,
        DeploymentCircuitBreaker: { Enable: true, Rollback: true },
      }),
    })
  })

  test('routes its hostname at priority 100 to its own target group', () => {
    template.hasResourceProperties(
      'AWS::ElasticLoadBalancingV2::ListenerRule',
      {
        Priority: 100,
        Conditions: [
          {
            Field: 'host-header',
            HostHeaderConfig: { Values: [config.domainName] },
          },
        ],
      }
    )
    template.hasResourceProperties('AWS::ElasticLoadBalancingV2::TargetGroup', {
      Port: 8080,
      HealthCheckPath: '/healthcheck',
      HealthCheckIntervalSeconds: 10,
      HealthyThresholdCount: 2,
      TargetGroupAttributes: Match.arrayWith([
        {
          Key: 'deregistration_delay.timeout_seconds',
          Value: String(config.deregistrationDelay.toSeconds()),
        },
      ]),
    })
  })
})

// Prod: the distribution must match the hand-made one it replaces.
describe('QuizNowStack (prod): CloudFront', () => {
  const template = quiznowTemplate('prod')

  test('distribution serves the frontend from S3 with the SPA rewrite', () => {
    template.hasResourceProperties('AWS::CloudFront::Distribution', {
      DistributionConfig: Match.objectLike({
        Aliases: ['quiznow.jtaylorsoftware.com'],
        DefaultRootObject: 'index.html',
        HttpVersion: 'http2',
        IPV6Enabled: true,
        PriceClass: 'PriceClass_All',
        ViewerCertificate: Match.objectLike({
          MinimumProtocolVersion: 'TLSv1.2_2021',
          SslSupportMethod: 'sni-only',
        }),
        DefaultCacheBehavior: Match.objectLike({
          ViewerProtocolPolicy: 'redirect-to-https',
          FunctionAssociations: [
            Match.objectLike({ EventType: 'viewer-request' }),
          ],
        }),
      }),
    })
    template.hasResourceProperties('AWS::CloudFront::Function', {
      FunctionConfig: Match.objectLike({ Runtime: 'cloudfront-js-2.0' }),
    })
  })

  test('/api/* goes to the VPC origin uncached, forwarding the Host header', () => {
    template.hasResourceProperties('AWS::CloudFront::Distribution', {
      DistributionConfig: Match.objectLike({
        CacheBehaviors: [
          Match.objectLike({
            PathPattern: '/api/*',
            CachePolicyId: CACHING_DISABLED,
            OriginRequestPolicyId: ALL_VIEWER,
            AllowedMethods: [
              'GET',
              'HEAD',
              'OPTIONS',
              'PUT',
              'PATCH',
              'POST',
              'DELETE',
            ],
          }),
        ],
        Origins: Match.arrayWith([
          Match.objectLike({
            VpcOriginConfig: Match.objectLike({
              VpcOriginId: { Ref: Match.stringLikeRegexp('vpcoriginid') },
            }),
          }),
        ]),
      }),
    })
  })

  test('bucket policy lets only this distribution read the frontend', () => {
    template.hasResourceProperties('AWS::S3::BucketPolicy', {
      Bucket: 'quiznow.jtaylorsoftware.com',
      PolicyDocument: {
        Statement: [
          Match.objectLike({
            Action: 's3:GetObject',
            Principal: { Service: 'cloudfront.amazonaws.com' },
            Condition: { StringEquals: { 'AWS:SourceArn': Match.anyValue() } },
          }),
        ],
      },
    })
  })

  test('has A and AAAA alias records', () => {
    for (const type of ['A', 'AAAA']) {
      template.hasResourceProperties('AWS::Route53::RecordSet', {
        Name: 'quiznow.jtaylorsoftware.com.',
        Type: type,
      })
    }
  })
})

// Dev: no CloudFront at all, just DNS to the platform's internet-facing ALB.
describe('QuizNowStack (dev): direct', () => {
  const template = quiznowTemplate('dev')

  test('creates no CloudFront resources or bucket policy', () => {
    template.resourceCountIs('AWS::CloudFront::Distribution', 0)
    template.resourceCountIs('AWS::CloudFront::Function', 0)
    template.resourceCountIs('AWS::S3::BucketPolicy', 0)
  })

  test('has one A alias record to the platform ALB, and no AAAA', () => {
    template.resourceCountIs('AWS::Route53::RecordSet', 1)
    template.hasResourceProperties('AWS::Route53::RecordSet', {
      Name: 'quiznow-dev.jtaylorsoftware.com.',
      Type: 'A',
      AliasTarget: Match.objectLike({
        DNSName: Match.objectLike({
          'Fn::Join': Match.arrayWith([
            Match.arrayWith([{ Ref: Match.stringLikeRegexp('albdnsname') }]),
          ]),
        }),
        HostedZoneId: {
          Ref: Match.stringLikeRegexp('albcanonicalhostedzoneid'),
        },
      }),
    })
  })
})
