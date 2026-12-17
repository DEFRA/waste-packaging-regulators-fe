import { createServer } from '../../server.js'

async function startServer() {
  const server = await createServer()
  await server.start()

  const hostForUrl =
    server.info.host === '0.0.0.0' ? 'localhost' : server.info.host
  const origin = `${server.info.protocol}://${hostForUrl}:${server.info.port}`

  server.logger.info('Server started successfully')
  server.logger.info(`Access your frontend on ${origin}`)

  const shutdown = async (signal) => {
    server.logger.info({ signal }, 'Shutting down')
    try {
      await server.stop({ timeout: 5000 })
    } finally {
      process.exit(0)
    }
  }
  process.once('SIGINT', () => {
    shutdown('SIGINT').catch(() => process.exit(1))
  })
  process.once('SIGTERM', () => {
    shutdown('SIGTERM').catch(() => process.exit(1))
  })

  return server
}

export { startServer }
