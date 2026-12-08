import { GetWebIdentityTokenCommand } from '@aws-sdk/client-sts'

const DEFAULT_TOKEN_DURATION_SECONDS = 300

export const generateToken = async (
  stsClient,
  audience,
  timeout,
  duration = DEFAULT_TOKEN_DURATION_SECONDS
) => {
  const command = new GetWebIdentityTokenCommand({
    SigningAlgorithm: 'RS256',
    Audience: [audience],
    DurationSeconds: duration
  })

  const { WebIdentityToken } = await stsClient.send(command, {
    abortSignal: AbortSignal.timeout(timeout)
  })

  if (!WebIdentityToken) {
    throw new Error('STS GetWebIdentityToken returned no token')
  }

  return WebIdentityToken
}
