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
          options: {
            auth: SESSION_USER_STRATEGY,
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
          options: {
            auth: SESSION_USER_STRATEGY,
            ...casesUnassignController
          }
        }
      ])
    }
  }
}
