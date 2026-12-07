import { describe, it, expect, vi } from 'vitest'
import hapi from '@hapi/hapi'
import { STSClient } from '@aws-sdk/client-sts'
import { awsClients } from './aws-clients.js'

async function createTestServer() {
  const server = hapi.server()
  server.decorate('server', 'logger', { info: vi.fn() })
  await server.register(awsClients)
  return server
}

describe('awsClients plugin', () => {
  it('exposes one STS client on the server and on each request', async () => {
    const server = await createTestServer()
    let requestSts
    server.route({
      method: 'GET',
      path: '/',
      handler(request) {
        requestSts = request.sts
        return 'ok'
      }
    })

    await server.inject('/')

    expect(server.sts).toBeInstanceOf(STSClient)
    expect(requestSts).toBe(server.sts)
  })

  it('destroys the STS client when the server stops', async () => {
    const server = await createTestServer()
    const destroy = vi.spyOn(server.sts, 'destroy')

    await server.initialize()
    await server.stop()

    expect(destroy).toHaveBeenCalledOnce()
  })
})
