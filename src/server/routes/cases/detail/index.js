import { casesDetailController } from './controller.js'
import { SESSION_USER_STRATEGY } from '#server/auth/session-user.js'

export const casesDetail = {
  plugin: {
    name: 'casesDetail',
    register(server) {
      server.route([
        {
          method: 'GET',
          path: '/cases/{caseType}/{id}',
          options: {
            auth: SESSION_USER_STRATEGY,
            ...casesDetailController
          }
        }
      ])
    }
  }
}
