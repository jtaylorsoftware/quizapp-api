# quiznow infra

AWS CDK app for quiznow's infrastructure. It runs the quizapp-api container on the shared jtaylorsoftware platform, which lives in a separate repo (`jtaylorsoftware/jtaylorsoftware-platform-cdk`).

| Stack          | Contents                                                                                                                                                  |
| -------------- | --------------------------------------------------------------------------------------------------------------------------------------------------------- |
| `quiznow-prod` | API ECS service + target group + host rule (priority 100); CloudFront distribution (S3 frontend + `/api/*` → API); frontend bucket policy; A/AAAA records |
| `quiznow-dev`  | Same API service; an A record to the dev platform's internet-facing ALB (reachable only from the dev allowlist). No CloudFront                            |

The matching `jtaylorsoftware-platform-<env>` stack must already exist. This app reads it through SSM using `lib/platform-client/`. That folder is a **copy** from the platform repo, so edit it there and re-copy.

## Image tag

The running image is the stack's `ImageTag` parameter, not a value in code.

```sh
npx cdk deploy quiznow-prod --parameters ImageTag=3.2.0   # deploy a new image
npx cdk deploy quiznow-prod                               # infra-only change: keeps the current image
```

Destroying a stack forgets the tag. A fresh deploy without `--parameters` falls back to `initialImageTag` in `lib/config.ts`.

## CI/CD (`.github/workflows/`)

- **`ci.yaml`:** on a semver tag, builds and pushes the image to GHCR, then deploys `quiznow-prod` with that tag after manual approval in the `prod` GitHub Environment. Pushes that only change `infra/` skip it.
- **`infra.yaml`:** tests and synthesizes on pushes that touch `infra/`. It also has a manual dispatch to deploy either environment, with an optional `image_tag` (leave it blank to keep the current image).
- **`deploy.yaml`:** the shared deploy job. It authenticates through GitHub OIDC using the `AWS_DEPLOY_ROLE_ARN` environment secret of the `dev` or `prod` GitHub Environment. It's a secret so GitHub masks the account ID in this public repo's logs.

A tag deploy applies every infra change at that commit, so run `npx cdk diff quiznow-prod` before tagging a release that includes `infra/` changes.

## Dev

Dev is on-demand. Bring the platform up first and tear apps down first:

```sh
# in the platform repo:  npx cdk deploy jtaylorsoftware-platform-dev
npx cdk deploy quiznow-dev --parameters ImageTag=<tag>
# ...
npx cdk destroy quiznow-dev
# in the platform repo:  npx cdk destroy jtaylorsoftware-platform-dev
```

## Commands

- `npm test`: template tests for both environments
- `npx cdk synth`: synthesize (no AWS credentials needed)
- `npx cdk diff quiznow-<env>`: compare with what's deployed
