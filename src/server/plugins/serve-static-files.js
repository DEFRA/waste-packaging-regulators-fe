import { config } from '#config/config.js'
import { statusCodes } from '../common/constants/status-codes.js'

function rejectQueryParams(query) {
  if (Object.keys(query).length > 0) {
    throw new Error('Query parameters are not allowed on static assets')
  }
  return query
}

export const serveStaticFiles = {
  plugin: {
    name: 'staticFiles',
    register(server) {
      const staticRouteOptions = () => ({
        auth: false,
        cache: {
          expiresIn: config.get('staticCacheTimeout'),
          privacy: 'private'
        },
        validate: {
          query: rejectQueryParams
        }
      })

      server.route([
        {
          options: staticRouteOptions(),
          method: 'GET',
          path: '/favicon.ico',
          handler(_request, h) {
            return h.response().code(statusCodes.noContent).type('image/x-icon')
          }
        },
        {
          options: staticRouteOptions(),
          method: 'GET',
          path: `${config.get('assetPath')}/{param*}`,
          handler: {
            directory: {
              path: '.',
              redirectToSlash: true
            }
          }
        }
      ])
    }
  }
}
