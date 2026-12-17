import inert from '@hapi/inert'

import { health } from '../routes/health/index.js'
import { auth } from '../routes/auth/index.js'
import { serveStaticFiles } from './serve-static-files.js'
import { config } from '#config/config.js'
import { certificatesOfComplianceList } from '../routes/certificatesOfCompliance/list/index.js'
import { certificatesOfComplianceDownload } from '../routes/certificatesOfCompliance/download/index.js'
import { certificatesOfComplianceDetail } from '../routes/certificatesOfCompliance/detail/index.js'
import { certificatesOfComplianceAccept } from '../routes/certificatesOfCompliance/accept/index.js'
import { certificatesOfComplianceCancel } from '../routes/certificatesOfCompliance/cancel/index.js'
import { rewriteDirectPrefix } from '../common/helpers/proxy/forwarded-prefix.js'
import { errorExamples } from '../routes/error/examples/index.js'
import { cookies } from '../routes/cookies/index.js'
import { casesList } from '../routes/cases/list/index.js'
import { casesDetail } from '../routes/cases/detail/index.js'
import { casesAccept } from '../routes/cases/accept/index.js'
import { casesCancel } from '../routes/cases/cancel/index.js'

export const router = {
  plugin: {
    name: 'router',
    async register(server) {
      server.ext('onRequest', rewriteDirectPrefix)

      await server.register([inert])

      // Health-check route. Used by platform to check if service is running, do not remove!
      await server.register([health])

      // Auth routes: /signin-oidc, /logout, /signed-out
      await server.register([auth])

      // Cookie settings
      await server.register([cookies])

      const cocPlugins = [
        certificatesOfComplianceList,
        certificatesOfComplianceDownload,
        certificatesOfComplianceDetail,
        certificatesOfComplianceAccept,
        certificatesOfComplianceCancel
      ]

      // Routes at / — matched both behind YARP proxy (which strips the prefix)
      // and on direct access (rewritten at onRequest above).
      await server.register(cocPlugins)

      await server.register([casesList, casesDetail, casesAccept, casesCancel])

      // Error page previews for design and QA — only enabled when mock data is active
      if (config.get('useMockApi')) {
        await server.register([errorExamples])
      }

      // Static assets
      if (!config.get('isProduction') && !config.get('isTest')) {
        await (async () => {
          const createViteServer = (await import('vite')).createServer
          const vite = await createViteServer({
            server: { middlewareMode: true },
            appType: 'custom'
          })

          server.events.on('stop', () => {
            vite.close().catch(() => {})
          })

          await server.register({
            plugin: (await import('@defra/hapi-connect')).default,
            options: {
              path: '/public',
              middleware: [vite.middlewares]
            }
          })
        })()
      } else {
        server.register(serveStaticFiles)
      }
    }
  }
}
