import {
  casesAssignToMeController,
  casesAssignToMeGetController,
  casesListController,
  casesUnassignController,
  casesUnassignGetController
} from './controller.js'
import { SESSION_USER_STRATEGY } from '#server/auth/session-user.js'

export const casesList = {
  plugin: {
    name: 'casesList',
    register(server) {
      server.route([
        {
          method: 'GET',
          path: '/cases',
          options: {
            auth: SESSION_USER_STRATEGY,
            ...casesListController
          }
        },
        {
          method: 'GET',
          path: '/cases/assign-to-me',
          options: {
            auth: SESSION_USER_STRATEGY,
            ...casesAssignToMeGetController
          }
        },
        {
          method: 'POST',
          path: '/cases/assign-to-me',
          // Auth is enforced in the handler after payload parsing and Crumb
          // CSRF validation so expired-session POSTs can stash selections
          // before redirecting to /signin-oidc.
          options: {
            auth: false,
            ...casesAssignToMeController
          }
        },
        {
          method: 'GET',
          path: '/cases/unassign',
          options: {
            auth: SESSION_USER_STRATEGY,
            ...casesUnassignGetController
          }
        },
        {
          method: 'POST',
          path: '/cases/unassign',
          // Same as /cases/assign-to-me: enforce auth in handler after Crumb
          // CSRF and payload parsing so expired-session POSTs can stash intent.
          options: {
            auth: false,
            ...casesUnassignController
          }
        }
      ])
    }
  }
}
