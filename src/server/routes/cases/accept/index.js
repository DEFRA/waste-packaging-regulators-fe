import { SESSION_USER_STRATEGY } from '#server/auth/session-user.js'
import {
  casesAcceptGetController,
  casesAcceptPostController
} from './controller.js'

export const casesAccept = {
  plugin: {
    name: 'casesAccept',
    register(server) {
      server.route([
        {
          method: 'GET',
          path: '/cases/{caseType}/{id}/accept',
          options: { auth: SESSION_USER_STRATEGY, ...casesAcceptGetController }
        },
        {
          method: 'POST',
          path: '/cases/{caseType}/{id}/accept',
          options: { auth: SESSION_USER_STRATEGY, ...casesAcceptPostController }
        }
      ])
    }
  }
}
