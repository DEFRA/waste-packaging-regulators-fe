import { describe, it, expect, vi } from 'vitest'
import { GetWebIdentityTokenCommand } from '@aws-sdk/client-sts'
import { generateToken } from './generate-token.js'

const AUDIENCE = 'api://case-management'
const TIMEOUT_MS = 5000

function fakeStsClient(response) {
  return { send: vi.fn().mockResolvedValue(response) }
}

function hangingStsClient() {
  return {
    send: vi.fn(
      (_command, { abortSignal }) =>
        new Promise((_resolve, reject) => {
          abortSignal.addEventListener('abort', () =>
            reject(abortSignal.reason)
          )
        })
    )
  }
}

describe('generateToken', () => {
  it('requests an RS256 token for the audience and returns it', async () => {
    const sts = fakeStsClient({ WebIdentityToken: 'signed-jwt' })

    const token = await generateToken(sts, AUDIENCE, TIMEOUT_MS, 120)

    expect(token).toBe('signed-jwt')
    const [command] = sts.send.mock.calls[0]
    expect(command).toBeInstanceOf(GetWebIdentityTokenCommand)
    expect(command.input).toEqual({
      SigningAlgorithm: 'RS256',
      Audience: [AUDIENCE],
      DurationSeconds: 120
    })
  })

  it('defaults the token duration to 300 seconds', async () => {
    const sts = fakeStsClient({ WebIdentityToken: 'signed-jwt' })

    await generateToken(sts, AUDIENCE, TIMEOUT_MS)

    const [command] = sts.send.mock.calls[0]
    expect(command.input.DurationSeconds).toBe(300)
  })

  it('sends the request with an abort signal', async () => {
    const sts = fakeStsClient({ WebIdentityToken: 'signed-jwt' })

    await generateToken(sts, AUDIENCE, TIMEOUT_MS)

    const [, options] = sts.send.mock.calls[0]
    expect(options.abortSignal).toBeInstanceOf(AbortSignal)
    expect(options.abortSignal.aborted).toBe(false)
  })

  it('aborts the STS call once the timeout elapses', async () => {
    const sts = hangingStsClient()

    await expect(generateToken(sts, AUDIENCE, 10)).rejects.toMatchObject({
      name: 'TimeoutError'
    })
  })

  it('throws when STS returns no token', async () => {
    const sts = fakeStsClient({})

    await expect(generateToken(sts, AUDIENCE, TIMEOUT_MS)).rejects.toThrow(
      'STS GetWebIdentityToken returned no token'
    )
  })

  it('propagates STS errors', async () => {
    const sts = { send: vi.fn().mockRejectedValue(new Error('AccessDenied')) }

    await expect(generateToken(sts, AUDIENCE, TIMEOUT_MS)).rejects.toThrow(
      'AccessDenied'
    )
  })
})
