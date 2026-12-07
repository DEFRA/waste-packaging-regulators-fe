import { GetWebIdentityTokenCommand } from '@aws-sdk/client-sts'
import { config } from '#config/config.js'

export const generateToken = async (stsClient, audience, duration = 300) => {
  const input = {
    SigningAlgorithm: 'RS256',
    Audience: audience,
    DurationSeconds: duration
  }
  const command = new GetWebIdentityTokenCommand()
  const { WebIdentifityToken, Expiration } = await stsClient.send(command)
  return webIdentity
}
