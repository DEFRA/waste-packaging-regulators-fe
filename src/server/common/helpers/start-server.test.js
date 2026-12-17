import { vi } from 'vitest'

import hapi from '@hapi/hapi'
import { statusCodes } from '../constants/status-codes.js'

describe('#startServer', () => {
  let createServerSpy
  let hapiServerSpy
  let startServerImport
  let createServerImport
  let originalCreateServer

  beforeAll(async () => {
    vi.stubEnv('PORT', '3097')

    createServerImport = await import('../../server.js')
    originalCreateServer = createServerImport.createServer
    startServerImport = await import('./start-server.js')

    createServerSpy = vi.spyOn(createServerImport, 'createServer')
    hapiServerSpy = vi.spyOn(hapi, 'server')
  }, 30000)

  afterAll(() => {
    vi.unstubAllEnvs()
    vi.restoreAllMocks()
  })

  async function startServerWithLoggerSpy({ hostAfterStart } = {}) {
    let infoSpy

    createServerSpy.mockImplementationOnce(async () => {
      const createdServer = await originalCreateServer()
      infoSpy = vi.spyOn(createdServer.logger, 'info')

      if (hostAfterStart) {
        const originalStart = createdServer.start.bind(createdServer)
        createdServer.start = async (...args) => {
          await originalStart(...args)
          createdServer.info.host = hostAfterStart
        }
      }

      return createdServer
    })

    const server = await startServerImport.startServer()

    return { server, infoSpy }
  }

  function expectStartupUrlsLogged(infoSpy, origin) {
    expect(infoSpy).toHaveBeenCalledWith(`Access your frontend on ${origin}`)
  }

  describe('When server starts', () => {
    let server

    afterEach(async () => {
      if (server) {
        await server.stop({ timeout: 0 })
        server = undefined
      }
    })

    test('Should start up server as expected', async () => {
      server = await startServerImport.startServer()

      expect(createServerSpy).toHaveBeenCalled()
      expect(hapiServerSpy).toHaveBeenCalled()

      const { result, statusCode } = await server.inject({
        method: 'GET',
        url: '/health'
      })

      expect(result).toEqual({ message: 'success' })
      expect(statusCode).toBe(statusCodes.ok)
    })

    test('logs localhost URLs when bound to 0.0.0.0', async () => {
      const { server: startedServer, infoSpy } =
        await startServerWithLoggerSpy()
      server = startedServer

      const origin = `${server.info.protocol}://localhost:${server.info.port}`

      expectStartupUrlsLogged(infoSpy, origin)
    })

    test('logs configured host URL when not bound to 0.0.0.0', async () => {
      const { server: startedServer, infoSpy } = await startServerWithLoggerSpy(
        { hostAfterStart: '127.0.0.1' }
      )
      server = startedServer

      const origin = `${server.info.protocol}://127.0.0.1:${server.info.port}`

      expectStartupUrlsLogged(infoSpy, origin)
    })
  })

  describe('When server start fails', () => {
    test('Should log failed startup message', async () => {
      createServerSpy.mockRejectedValueOnce(new Error('Server failed to start'))

      await expect(startServerImport.startServer()).rejects.toThrow(
        'Server failed to start'
      )
    })
  })

  describe('shutdown signals', () => {
    let onceSpy
    let exitSpy
    let server
    let shutdownPort = 4100

    beforeEach(() => {
      vi.stubEnv('PORT', String(shutdownPort++))
      onceSpy = vi.spyOn(process, 'once')
      exitSpy = vi.spyOn(process, 'exit').mockImplementation(() => {})
    })

    afterEach(async () => {
      onceSpy.mockRestore()
      exitSpy.mockRestore()
      if (server) {
        await server.stop({ timeout: 0 })
        server = undefined
      }
    })

    function signalHandler(signal) {
      const call = onceSpy.mock.calls.find(([name]) => name === signal)
      expect(call).toBeDefined()
      return call[1]
    }

    test('registers SIGINT and SIGTERM handlers on start', async () => {
      server = await startServerImport.startServer()

      expect(onceSpy).toHaveBeenCalledWith('SIGINT', expect.any(Function))
      expect(onceSpy).toHaveBeenCalledWith('SIGTERM', expect.any(Function))
    })

    test('SIGINT stops the server and exits with code 0', async () => {
      server = await startServerImport.startServer()
      const stopSpy = vi.spyOn(server, 'stop')

      signalHandler('SIGINT')()

      await vi.waitFor(() => {
        expect(stopSpy).toHaveBeenCalledWith({ timeout: 5000 })
        expect(exitSpy).toHaveBeenCalledWith(0)
      })
      server = undefined
    })

    test('SIGTERM stops the server and exits with code 0', async () => {
      server = await startServerImport.startServer()
      const stopSpy = vi.spyOn(server, 'stop')

      signalHandler('SIGTERM')()

      await vi.waitFor(() => {
        expect(stopSpy).toHaveBeenCalledWith({ timeout: 5000 })
        expect(exitSpy).toHaveBeenCalledWith(0)
      })
      server = undefined
    })

    test('SIGINT exits with code 1 when stop fails', async () => {
      server = await startServerImport.startServer()
      const originalStop = server.stop.bind(server)
      vi.spyOn(server, 'stop').mockRejectedValue(new Error('stop failed'))

      signalHandler('SIGINT')()

      await vi.waitFor(() => {
        expect(exitSpy).toHaveBeenCalledWith(1)
      })

      server.stop.mockRestore()
      await originalStop({ timeout: 0 })
      server = undefined
    })
  })
})
