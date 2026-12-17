// The Case Management feature flags and API client settings, kept apart so
// config.js stays a readable size.
export const caseManagementConfig = {
  caseManagement: {
    enabled: {
      doc: 'Serve the case management case list at /cases',
      format: Boolean,
      default: false,
      env: 'CASE_MANAGEMENT_ENABLED'
    },
    assignEnabled: {
      doc: 'Show the Assign button on the case management list page',
      format: Boolean,
      default: false,
      env: 'CASE_MANAGEMENT_ASSIGN_ENABLED'
    }
  },
  caseManagementApi: {
    baseUrl: {
      doc: 'Case Management API base URL',
      format: String,
      default: 'http://localhost:8085',
      env: 'CASE_MANAGEMENT_API_BASE_URL'
    },
    requestTimeoutMs: {
      doc: 'Per-request timeout (ms) for Case Management API calls',
      format: 'nat',
      default: 30000,
      env: 'CASE_MANAGEMENT_API_REQUEST_TIMEOUT_MS'
    },
    clientId: {
      doc: 'CDP client id sent as x-cdp-client-id. Must match Auth__ManagementFeClientId on the Case Management service.',
      format: String,
      default: 'frontend',
      env: 'CASE_MANAGEMENT_API_CLIENT_ID'
    },
    authKey: {
      doc: 'API key sent as x-cdp-auth-key (matches AUTH_API_KEY__MANAGEMENT_FE on Case Management). Empty in local Development.',
      format: String,
      default: '',
      env: 'CASE_MANAGEMENT_API_AUTH_KEY',
      sensitive: true
    },
    xApiKey: {
      doc: 'CDP ephemeral API key for protected Case Management endpoints in dev',
      format: String,
      nullable: true,
      default: null,
      env: 'CASE_MANAGEMENT_API_X_API_KEY',
      sensitive: true
    },
    webIdentityAudience: {
      doc: 'The audience used when generating WebIdentity tokens to access the Case Management APIs',
      format: String,
      default: 'waste-packaging-regulators-fe',
      env: 'CASE_MANAGEMENT_WEB_IDENTITY_AUDIENCE'
    }
  }
}
