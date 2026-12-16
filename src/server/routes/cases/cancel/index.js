import { SESSION_USER_STRATEGY } from '#server/auth/session-user.js'
import {
  casesCancelCheckGetController,
  casesCancelEmailPreviewGetController,
  casesCancelGetController,
  casesCancelPostController,
  casesCancelReasonGetController,
  casesCancelReasonPostController
} from './controller.js'

const route = (method, path, controller) => ({
  method,
  path: `/cases/{caseType}/{id}/cancel${path}`,
  options: { auth: SESSION_USER_STRATEGY, ...controller }
})

export const casesCancel = {
  plugin: {
    name: 'casesCancel',
    register(server) {
      server.route([
        route('GET', '/reason', casesCancelReasonGetController),
        route('POST', '/reason', casesCancelReasonPostController),
        route('GET', '/check', casesCancelCheckGetController),
        route('GET', '/email-preview', casesCancelEmailPreviewGetController),
        route('GET', '', casesCancelGetController),
        route('POST', '', casesCancelPostController)
      ])
    }
  }
}
