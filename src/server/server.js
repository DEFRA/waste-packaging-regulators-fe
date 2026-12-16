import fs from 'node:fs'
import path from 'node:path'
import hapi from '@hapi/hapi'
import Scooter from '@hapi/scooter'
import bell from '@hapi/bell'

import { router } from './plugins/router.js'
import { config } from '#config/config.js'
import { pulse } from './plugins/pulse.js'
import { catchAll } from './common/helpers/errors.js'
import { handleApiErrorPreResponse } from './common/helpers/handle-api-error.js'
import { nunjucksConfig } from '#config/nunjucks/nunjucks.js'
import { setupProxy } from './common/helpers/proxy/setup-proxy.js'
import { applyForwardedPrefixToCookiePath } from './common/helpers/proxy/forwarded-prefix.js'
import { bellRedirectLocation } from './auth/azure-ad-b2c.js'
import { registerSessionUserStrategy } from './auth/session-user.js'
import { requestTracing } from './plugins/request-tracing.js'
import { requestLogger } from './plugins/request-logger.js'
import { boomErrorLogger } from './plugins/boom-error-logger.js'
import { sessionCache } from './plugins/session-cache.js'
import { crumb } from './plugins/crumb.js'
import { maintenance } from './plugins/maintenance.js'
import { getCacheEngine } from './common/helpers/session-cache/cache-engine.js'
import { secureContext } from '@defra/hapi-secure-context'
import { contentSecurityPolicy } from './plugins/content-security-policy.js'
import { forwardedPrefixRedirects } from './plugins/forwarded-prefix-redirects.js'
import { accountDetailsContext } from './plugins/account-details-context.js'
import { metrics } from '@defra/cdp-metrics'
import { resolveMockAuthProfile } from '#mocks/mock-auth-users.js'
import { awsClients } from '#services/aws/aws-clients.js'

/**
 * Bell `location` must be the app origin (see `@hapi/bell`: redirect_uri = location + request.path).
 * `AZURE_AD_B2C_REDIRECT_URI` may be a full URL or a path.
 */
export function bellRedirectOrigin(redirectUri, tls) {
  if (!redirectUri) {
    return undefined
  }
  if (/^https?:\/\//i.test(redirectUri)) {
    const u = new URL(redirectUri)
    if (tls && u.protocol === 'http:') {
      u.protocol = 'https:'
    }
    return u.origin + u.pathname.slice(0, u.pathname.lastIndexOf('/'))
  }
  const scheme = tls ? 'https' : 'http'
  const host = config.get('host')
  const hostForUrl = host === '0.0.0.0' ? 'localhost' : host
  const base = `${scheme}://${hostForUrl}:${config.get('port')}`
  return new URL(redirectUri, base).origin
}

const authStrategyName = 'azure-ad-b2c'

function registerAuthStrategy(server) {
  const azureAdB2cConfig = config.get('auth.azureAdB2c')

  if (config.get('useMockAuth')) {
    server.auth.scheme('mock', () => ({
      authenticate: (_request, h) =>
        h.authenticated({
          credentials: {
            profile: resolveMockAuthProfile()
          }
        })
    }))
    server.auth.strategy(authStrategyName, 'mock')
    return
  }

  server.auth.strategy(authStrategyName, 'bell', {
    provider: {
      name: authStrategyName,
      protocol: 'oauth2',
      useParamsAuth: true,
      auth:
        azureAdB2cConfig.instance && azureAdB2cConfig.domain
          ? `${azureAdB2cConfig.instance}/${azureAdB2cConfig.domain}/${azureAdB2cConfig.userFlow}/oauth2/v2.0/authorize`
          : `https://${azureAdB2cConfig.tenantName}.b2clogin.com/${azureAdB2cConfig.tenantName}.onmicrosoft.com/${azureAdB2cConfig.userFlow}/oauth2/v2.0/authorize`,
      token:
        azureAdB2cConfig.instance && azureAdB2cConfig.domain
          ? `${azureAdB2cConfig.instance}/${azureAdB2cConfig.domain}/${azureAdB2cConfig.userFlow}/oauth2/v2.0/token`
          : `https://${azureAdB2cConfig.tenantName}.b2clogin.com/${azureAdB2cConfig.tenantName}.onmicrosoft.com/${azureAdB2cConfig.userFlow}/oauth2/v2.0/token`,
      scope: ['openid', 'profile', 'offline_access'],
      profile(_credentials, params) {
        const idToken = params.id_token
        if (!idToken) {
          return
        }
        const payload = idToken.split('.')[1]
        const claims = JSON.parse(
          Buffer.from(payload, 'base64url').toString('utf8')
        )
        _credentials.profile = claims
      }
    },
    password: azureAdB2cConfig.cookiePassword,
    clientId: azureAdB2cConfig.clientId,
    clientSecret: azureAdB2cConfig.clientSecret,
    isSecure: azureAdB2cConfig.isSecure,
    // Lax so top-level B2C callbacks send the state cookie without Bell's meta-refresh retry
    isSameSite: 'Lax',
    location: (request) => bellRedirectLocation(request),
    config: {
      tenant: azureAdB2cConfig.domain,
      discovery:
        azureAdB2cConfig.instance && azureAdB2cConfig.domain
          ? `${azureAdB2cConfig.instance}/${azureAdB2cConfig.domain}/${azureAdB2cConfig.userFlow}/v2.0/.well-known/openid-configuration`
          : `https://${azureAdB2cConfig.tenantName}.b2clogin.com/${azureAdB2cConfig.tenantName}.onmicrosoft.com/${azureAdB2cConfig.userFlow}/v2.0/.well-known/openid-configuration`
    }
  })
}

function createHapiServer(tls) {
  const server = hapi.server({
    tls,
    host: config.get('host'),
    port: config.get('port'),
    routes: {
      validate: {
        options: {
          abortEarly: false
        }
      },
      files: {
        relativeTo: path.resolve(config.get('root'), '.public')
      },
      security: {
        hsts: {
          maxAge: 31536000,
          includeSubDomains: true,
          preload: false
        },
        xss: 'enabled',
        noSniff: true,
        xframe: true
      }
    },
    router: {
      stripTrailingSlash: true
    },
    cache: [
      {
        name: config.get('session.cache.name'),
        engine: getCacheEngine(config.get('session.cache.engine'))
      }
    ],
    state: {
      strictHeader: false,
      contextualize: applyForwardedPrefixToCookiePath
    }
  })

  // Disable the path-prefix contextualize function for the cookies policy cookie
  // so that its path remains `/` and applies to all apps sharing the same proxy domain.
  server.state('cookies_policy', { contextualize: () => {} })

  return server
}

export async function createServer() {
  // Intercept backend calls with MSW so the app runs without live
  // waste-obligations / waste-organisations / Account services.
  // Off by default in production; set MOCK_API=true to enable in a deployed environment.
  if (config.get('useMockApi')) {
    const { startMockApi } = await import('#mocks/server.js')
    await startMockApi()
  }

  setupProxy()
  const isDevelopment = config.get('isDevelopment')
  const certsDir = path.resolve(config.get('root'), 'certs')
  const tls =
    isDevelopment && fs.existsSync(path.join(certsDir, 'localhost-key.pem'))
      ? {
          key: fs.readFileSync(path.join(certsDir, 'localhost-key.pem')),
          cert: fs.readFileSync(path.join(certsDir, 'localhost-cert.pem'))
        }
      : undefined

  const server = createHapiServer(tls)
  await server.register([
    bell,
    requestLogger,
    requestTracing,
    boomErrorLogger,
    metrics,
    secureContext,
    awsClients,
    pulse,
    sessionCache,
    accountDetailsContext,
    nunjucksConfig,
    maintenance,
    crumb,
    Scooter,
    contentSecurityPolicy,
    forwardedPrefixRedirects
  ])

  registerAuthStrategy(server)
  registerSessionUserStrategy(server)

  await server.register([
    router // Register all the controllers/routes defined in src/server/plugins/router.js
  ])

  server.ext({
    type: 'onPreResponse',
    method: handleApiErrorPreResponse,
    options: {
      before: 'boom-error-logger'
    }
  })

  server.ext({
    type: 'onPreResponse',
    method: catchAll,
    options: {
      before: 'blankie'
    }
  })

  return server
}
