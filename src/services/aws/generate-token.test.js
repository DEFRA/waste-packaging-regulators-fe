import { describe, it, expect, vi } from 'vitest'
import { GetWebIdentityTokenCommand } from '@aws-sdk/client-sts'
import { generateToken } from './generate-token.js'

function fakeStsClient(response) {
  return { send: vi.fn().mockResolvedValue(response) }
}

describe('generateToken', () => {
  it('requests an RS256 token for the audience and returns it', async () => {
    const sts = fakeStsClient({ WebIdentityToken: 'signed-jwt' })

    const token = await generateToken(sts, 'api://case-management', 120)

    expect(token).toBe('signed-jwt')
    const [command] = sts.send.mock.calls[0]
    expect(command).toBeInstanceOf(GetWebIdentityTokenCommand)
    expect(command.input).toEqual({
      SigningAlgorithm: 'RS256',
      Audience: ['api://case-management'],
      DurationSeconds: 120
    })
  })

  it('defaults the token duration to 300 seconds', async () => {
    const sts = fakeStsClient({ WebIdentityToken: 'signed-jwt' })

    await generateToken(sts, 'api://case-management')

    const [command] = sts.send.mock.calls[0]
    expect(command.input.DurationSeconds).toBe(300)
  })

  it('throws when STS returns no token', async () => {
    const sts = fakeStsClient({})

    await expect(generateToken(sts, 'api://case-management')).rejects.toThrow(
      'STS GetWebIdentityToken returned no token'
    )
  })

  it('propagates STS errors', async () => {
    const sts = { send: vi.fn().mockRejectedValue(new Error('AccessDenied')) }

    await expect(generateToken(sts, 'api://case-management')).rejects.toThrow(
      'AccessDenied'
    )
  })
})
