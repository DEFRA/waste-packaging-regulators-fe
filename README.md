# waste-packaging-regulators-fe

[CDP portal: waste-packaging-regulators-fe (private)](https://portal.cdp-int.defra.cloud/services/waste-packaging-regulators-fe)

---

The regulator-facing frontend for DEFRA's Extended Producer Responsibility (EPR) for packaging.

Regulators — the Environment Agency, Natural Resources Wales, the Scottish Environment Protection Agency and the Northern Ireland Environment Agency — use it to review, accept and cancel producers' and compliance schemes' certificates of compliance, and to work their case-management caseload.

It is a server-rendered [hapi](https://hapi.dev/) app using GOV.UK Frontend and MOJ Frontend via Nunjucks, hosted on DEFRA's Core Delivery Platform (CDP).

Users do not reach this app directly: it sits behind the [regulators-waste-proxy](https://github.com/DEFRA/regulators-waste-proxy) reverse proxy, which serves it under `/certificates-of-compliance`, strips that prefix and passes it on in `X-Forwarded-Prefix` so the app can build its own URLs (see [`forwarded-prefix.js`](./src/server/common/helpers/proxy/forwarded-prefix.js)).

Users sign in with Azure AD B2C, and the app calls these backends:

- [waste-obligations](https://github.com/DEFRA/waste-obligations)
- [waste-organisations](https://github.com/DEFRA/waste-organisations)
- [epr-backend-account-microservice](https://github.com/DEFRA/epr-backend-account-microservice) (the EPR Account API)
- [waste-regulator-case-management](https://github.com/DEFRA/waste-regulator-case-management)

The app began from the [CDP Node.js frontend template](https://github.com/DEFRA/cdp-node-frontend-template), so some of the platform sections below (caching, Redis, proxy, Docker) come from there.

Agents and new contributors: see [AGENTS.md](./AGENTS.md) for layout and conventions.

- [Requirements](#requirements)
  - [Node.js](#nodejs)
- [Server-side Caching](#server-side-caching)
- [Redis](#redis)
- [Proxy](#proxy)
- [Local Development](#local-development)
  - [Setup](#setup)
    - [Nix dev shell (optional)](#nix-dev-shell-optional)
  - [Git hooks](#git-hooks)
  - [AI code review](#ai-code-review)
  - [Development](#development)
  - [Welsh / English (i18n)](#welsh--english-i18n)
  - [Mock API](#mock-api)
  - [Case Management API (local)](#case-management-api-local)
  - [Country-specific mock data](#country-specific-mock-data)
  - [Alternate backend API profiles](#alternate-backend-api-profiles)
    - [Run against regulator-tooling-stack](#run-against-regulator-tooling-stack)
  - [HTTPS for local development](#https-for-local-development)
  - [Production](#production)
  - [Npm scripts](#npm-scripts)
  - [Update dependencies](#update-dependencies)
  - [Formatting](#formatting)
    - [Windows prettier issue](#windows-prettier-issue)
- [Docker](#docker)
  - [Development image](#development-image)
  - [Production image](#production-image)
  - [Docker Compose](#docker-compose)
  - [Dependabot](#dependabot)
  - [SonarCloud](#sonarcloud)
- [Licence](#licence)
  - [About the licence](#about-the-licence)

## Requirements

### Node.js

Please install Node Version Manager [nvm](https://github.com/creationix/nvm)

To use the correct version of Node.js for this application, via nvm:

```bash
cd waste-packaging-regulators-fe
nvm use
```

You can alternatively use [mise-en-place](https://mise.jdx.dev/) with [`idiomatic_version_file_enable_tools`](https://mise.jdx.dev/configuration.html#idiomatic-version-files) enabled which will respect the [`.nvmrc`](.nvmrc).

## Server-side Caching

We use Catbox for server-side caching. By default the service will use CatboxRedis when deployed and CatboxMemory for
local development.
You can override the default behaviour by setting the `SESSION_CACHE_ENGINE` environment variable to either `redis` or
`memory`.

Please note: CatboxMemory (`memory`) is _not_ suitable for production use! The cache will not be shared between each
instance of the service and it will not persist between restarts.

## Redis

Redis is an in-memory key-value store. Every instance of a service has access to the same Redis key-value store similar
to how services might have a database (or MongoDB). All frontend services are given access to a namespaced prefixed that
matches the service name. e.g. `my-service` will have access to everything in Redis that is prefixed with `my-service`.

If your service does not require a session cache to be shared between instances or if you don't require Redis, you can
disable setting `SESSION_CACHE_ENGINE=false` or changing the default value in `src/config/index.js`.

## Proxy

We are using forward-proxy which is set up by default. To make use of this: `import { fetch } from 'undici'` then
because of the `setGlobalDispatcher(new ProxyAgent(proxyUrl))` calls will use the ProxyAgent Dispatcher

If you are not using Wreck, Axios or Undici or a similar http that uses `Request`. Then you may have to provide the
proxy dispatcher:

To add the dispatcher to your own client:

```javascript
import { ProxyAgent } from 'undici'

return await fetch(url, {
  dispatcher: new ProxyAgent({
    uri: proxyUrl,
    keepAliveTimeout: 10,
    keepAliveMaxTimeout: 10
  })
})
```

## Local Development

### Setup

Install application dependencies:

```bash
npm install
```

Build frontend assets:

```bash
npm run build:frontend
```

#### Nix dev shell (optional)

[`flake.nix`](./flake.nix) provides a dev shell with tools used by this repo.

Run `nix develop` or use [direnv](https://direnv.net/) to activate the development tools for this repo

We have not added nodejs to the nix shell, preferring nvm/mise due to more precise version pinning in order to to avoid unexpected behaviour differences across minor node versions.

### Git hooks

Install git hooks (optional)

```bash
npm run git:hooks
```

### AI code review

`npm run review` asks an AI agent to review your branch against `main` (plus any
uncommitted work), following the skill in
[.agents/skills/pr-review](./.agents/skills/pr-review/SKILL.md). It also fetches
the branch's Jira story and checks the change against its acceptance criteria.

```bash
npm run review                         # this branch vs origin/main + uncommitted work
npm run review -- origin/main...HEAD   # a specific git range
JIRA_ISSUE=AMCR-123 npm run review     # use a different Jira ticket
```

It exits `0` with no Blocking findings, `1` with Blocking findings and `2` if the
review did not run. You can also ask an agent directly, e.g. `/pr-review` in
Claude Code.

#### Choosing the agent

By default the first of `claude`, `codex` or `gemini` on your `PATH` is used. To
pick one, or use another agent CLI:

| Variable          | Example                    | Purpose                                           |
| ----------------- | -------------------------- | ------------------------------------------------- |
| `PR_REVIEW_AGENT` | `codex`                    | `claude`, `codex` or `gemini`                     |
| `PR_REVIEW_CMD`   | `my-agent run --read-only` | Any command; the prompt is passed as its last arg |

#### Jira

The Jira ticket is taken from the branch name, e.g. `AMCR-506-MapCSONameCorrectly`
→ `AMCR-506` (falling back to the commit messages). The story is read from the
ticket's description. If the variables below are not set, or Jira cannot be
reached, the review runs without the story.

| Variable            | Required | Purpose                                                                            |
| ------------------- | -------- | ---------------------------------------------------------------------------------- |
| `JIRA_BASE_URL`     | Yes      | `https://api.atlassian.com/ex/jira/<cloudId>` — see below                          |
| `JIRA_API_TOKEN`    | Yes      | Your [Jira API token](https://id.atlassian.com/manage-profile/security/api-tokens) |
| `JIRA_EMAIL`        | Cloud    | Your Jira account email (leave unset for a Data Center personal access token)      |
| `JIRA_EXTRA_FIELDS` | No       | Extra fields to include, e.g. `customfield_10100`                                  |
| `JIRA_PROJECT`      | No       | Ticket prefix to look for in the branch name (default `AMCR`)                      |

##### Creating the API token

The review only reads tickets, so give the token read access and nothing else:

1. Go to [Atlassian API tokens](https://id.atlassian.com/manage-profile/security/api-tokens)
   and choose **Create API token with scopes**.
2. Name it (e.g. `pr-review`) and pick an expiry.
3. Choose the **Jira** app.
4. Select the single scope **`read:jira-work`** (read issues and their fields).
   Do not add any `write:` or `manage:` scopes.
5. Create the token and copy it — it is only shown once.

A scoped token only works through Atlassian's API gateway, not your site's own
URL (that returns `401`). Find your site's cloud ID:

```bash
curl -s https://<site>.atlassian.net/_edge/tenant_info
# {"cloudId":"abcd1234-..."}
```

and use `https://api.atlassian.com/ex/jira/<cloudId>` as `JIRA_BASE_URL`.

> A token made with plain **Create API token** (no scopes) works against
> `https://<site>.atlassian.net` directly, but has your account's full access,
> including write — prefer the scoped token.

##### Setting the variables

Set them in your shell profile (e.g. `~/.zshrc`), never in a committed file. On
macOS you can keep the token in the Keychain rather than in plain text:

```bash
security add-generic-password -a "$USER" -s jira-api-token -w '<your token>'
```

```bash
# ~/.zshrc
export JIRA_BASE_URL=https://api.atlassian.com/ex/jira/<cloudId>
export JIRA_EMAIL=you@example.com
export JIRA_API_TOKEN=$(security find-generic-password -s jira-api-token -w)
```

Open a new terminal, then check the connection:

```bash
sh scripts/pr-review-jira.sh AMCR-506
```

### Development

To run the application in `development` mode run:

```bash
npm run dev
```

This uses mock API responses and a stub auth strategy (no backends required, no B2C round-trip). Routes that check for a signed-in user see a mock regulator automatically — by default an Environment Agency user. See [Country-specific mock data](#country-specific-mock-data) to sign in as NRW, SEPA, or NIEA instead.

In development the app embeds Vite for frontend assets. Vite opens a **WebSocket on port 24678** for hot module reload. If startup logs `WebSocket server error: Port 24678 is already in use`, another `npm run dev` (or a stuck process from a prior run) is still holding that port — stop it, or set `VITE_HMR_PORT` to a free port (or `VITE_HMR=false`) in `.env`.

### Welsh / English (i18n)

Locale support follows the same approach as [waste-obligations-frontend](https://github.com/DEFRA/waste-obligations-frontend): translations live in `src/server/locales/en.json` and `cy.json`, resolved via `getLocale(request)` (`?lang=` query param, then OAuth session `authLocale`, then `Accept-Language`, default `en`).

When the active locale is Welsh, internal links append `?lang=cy` (English omits the param). Templates receive a request-scoped `localeUrl(href)` helper from the Nunjucks context; server-side code uses `localeUrl(href, locale)`, `bindLocaleUrl(locale)`, or `redirectWithLocale(h, request, path)` from `src/server/common/helpers/i18n/locale-url.js`.

Add or change strings in `src/server/locales/en.json`. Add Welsh translations only in `cy.json` — omit keys that are not yet translated. Missing or blank `cy` keys fall back to English at runtime via `translate.js`.

Switch language locally with the Cymraeg / English toggle in the service navigation, or append `?lang=cy` to any URL.

### Mock API

With `MOCK_API=true` (the default outside production), the backend calls to the
waste-obligations, waste-organisations, Account and Case Management APIs are intercepted in-process
by [Mock Service Worker](https://mswjs.io/) and answered from local fixtures. The
production code makes ordinary `fetch` calls and is unaware of the mock — nothing
is branched on `MOCK_API` outside the mock layer.

The default data deliberately covers every variation (met / not met / no data, each
submission status, direct producers and compliance schemes), so you can eyeball them
all locally — visit the certificates-of-compliance pages after `npm run dev`. The
mock is stateless: accepting or cancelling a certificate returns the same fixture
data on the next request (the success banner is driven by the session, not the mock).
This keeps every request deterministic and makes parallel test runs safe.

Set `MOCK_ERROR_STATUS=<http status>` alongside `MOCK_API=true` to make every
mocked call return that status instead of data, so you can walk a journey into the
real error pages without a failing backend.

`MOCK_API` defaults to `false` in production, but can be set to `true` in any
deployed environment (e.g. a demo or smoke-test instance) to run the app without
live backend services. Pair with `MOCK_AUTH=true` to bypass Azure AD B2C in the
same environment.

The mock layer's design, structure and how to work with it: see
[`src/mocks/README.md`](./src/mocks/README.md).

### Case Management API (local)

The Case Management service runs separately ([`waste-regulator-case-management`](https://github.com/DEFRA/waste-regulator-case-management)). By default this frontend targets `http://localhost:8085` (`CASE_MANAGEMENT_API_BASE_URL`), which matches `dotnet run` on that repo.

- **`npm run dev`** — MSW serves Case Management from fixtures (no CM process required).
- **`npm run dev:local-case-management`** — sets `MOCK_API=false` and calls a real API at `http://localhost:8085`. Start Mongo and the Case Management API first (see that repo's README). Optional overrides: copy `.env.example` to `.env`.

The case list is served at `/cases` only when `CASE_MANAGEMENT_ENABLED=true` (and the placeholder `Assign` button is shown when `CASE_MANAGEMENT_ASSIGN_ENABLED=true`).

Deployed dev environments also need `CASE_MANAGEMENT_API_AUTH_KEY` and `CASE_MANAGEMENT_API_X_API_KEY` so the BFF can authenticate to Case Management and pass the ephemeral API gateway.

`/health/all` includes a `case-management-secure` check: it requests an AWS STS WebIdentity token for the `caseManagementApi.webIdentityAudience` audience and calls `GET {CASE_MANAGEMENT_API_BASE_URL}/health/secure` with it as a bearer token. The service's IAM role needs `sts:GetWebIdentityToken`; until it has that the check reports `degraded` (the endpoint still returns 200).

### Country-specific mock data

When `MOCK_AUTH=true` (the default in local development), the signed-in regulator
persona and the obligations list country filter can be switched to match each UK
nation. This lets you eyeball nation-specific journeys — Welsh cancellation emails,
country-filtered lists, regulator display names — without live backends or real B2C
accounts.

Set `MOCK_AUTH_USER` (config key `mockAuthUser`, env var `MOCK_AUTH_USER`) to
choose the regulator persona. Defaults to `en` (Environment Agency). UI language
(`?lang=cy`, the Cymraeg toggle) is independent — use it only for Welsh/English
copy, not to select the regulator nation.

| Value | Regulator                              | Session `nationId` | List country filter |
| ----- | -------------------------------------- | ------------------ | ------------------- |
| `en`  | Environment Agency (default)           | 1                  | `GB-ENG`            |
| `cy`  | Natural Resources Wales                | 4                  | `GB-WLS`            |
| `sct` | Scottish Environment Protection Agency | 3                  | `GB-SCT`            |
| `nir` | Northern Ireland Environment Agency    | 2                  | `GB-NIR`            |

Examples:

```bash
# Scotland — list shows only Scottish orgs
cross-env MOCK_AUTH_USER=sct npm run dev

# Northern Ireland
cross-env MOCK_AUTH_USER=nir npm run dev

# Wales — NRW regulator; add ?lang=cy in the browser for Welsh UI
cross-env MOCK_AUTH_USER=cy npm run dev
```

Each non-England nation has a dedicated direct producer in the default fixtures
with pending and accepted certificates, wired across all three backend mocks:

| Nation           | Organisation                    | Reference |
| ---------------- | ------------------------------- | --------- |
| Wales            | Cwmni Pacio Cymru Ltd           | 401582    |
| Scotland         | Highland Packaging Ltd          | 502691    |
| Northern Ireland | Belfast Packaging Solutions Ltd | 603714    |

England continues to use the existing default orgs (Howco, Greenfield, etc.) with
`GB-ENG` and EA. Compliance records carry per-record `businessCountry`,
`environmentalRegulator`, and `regulatorEmail`; accepted Welsh, Scottish, and
Northern Irish records show the matching nation regulator in the audit trail.

Implementation detail: [`src/mocks/mock-auth-users.js`](./src/mocks/mock-auth-users.js)
and [`src/mocks/identities.js`](./src/mocks/identities.js).

### Alternate backend API profiles

#### Run against dev environment

Real backends, real B2C:

```bash
npm run dev:dev-backends
```

Secrets (`AZURE_AD_B2C_CLIENT_SECRET`, API auth/keys) are not set by the script; inject them separately (e.g. via [gopass](https://github.com/gopasspw/gopass) or `.env`).

#### Run against [docker-compose local environment](https://github.com/DEFRA/epr-local-environment)

Docker backends, mock B2C.

Bring up the docker environment:

```bash
cd epr-local-environment
docker compose --profile regulator up -d
```

The `regulator` profile also brings up the containerised version of this frontend and its nginx proxy, which publishes host `:3000` and will clash with `npm run dev`.

Before running the frontend locally, stop the containers occupying that port:

```bash
docker compose stop waste-packaging-regulators-fe-proxy waste-packaging-regulators-fe
```

Run this frontend against the docker services:

```bash
cd waste-packaging-regulators-fe
npm run dev:docker-backends
```

API auth secrets are not set by the script; inject them separately if the docker backends require them.

#### Run against [regulator-tooling-stack](https://github.com/DEFRA/waste-packaging-regulator-tests/tree/main/regulator-tooling-stack)

WireMock stubs and seeded case management from the regulator-tooling team, with B2C mock sign-in, served at **https://localhost:3000** through `regulators-waste-proxy` (same path layout as CDP).

From `waste-packaging-regulator-tests/regulator-tooling-stack`:

```bash
docker compose -f compose.yml -f compose.host-npm-dev.yml up -d --wait
```

Trust the stack root CA in your browser (`certs/README.md` in the tooling-stack folder). Sign-in uses the stack's **B2C mock** at `https://localhost:8443` (not `MOCK_AUTH`).

In this repo:

```bash
npm run dev:tooling-stack
```

That runs `setup:tooling-stack-env` (`.env` from `.env.tooling-stack.example` plus `TRUSTSTORE_EPR_LOCAL_ROOT_CA` so Node trusts the mock's HTTPS for the token exchange) and starts the app.

The app listens on **http://localhost:3010**; use **https://localhost:3000/certificates-of-compliance/** in the browser. B2C users are in the stack's `b2c-mock/users.json` (e.g. Regulator Admin England).

If you use an HTTP proxy locally, add `NO_PROXY=localhost,127.0.0.1` to `.env` so token calls to the mock are not proxied.

#### Mock AzureB2C auth

Config setting `MOCK_AUTH` bypasses Azure AD B2C with a stub auth strategy. Pair
with `MOCK_AUTH_USER` to choose the regulator nation — see
[Country-specific mock data](#country-specific-mock-data).

### HTTPS for local development

Azure AD B2C will only redirect back to an HTTPS URL, so the app needs to serve
HTTPS locally for end-to-end auth flows to work.

The server enables TLS automatically when **both** are true:

1. `NODE_ENV=development` (set by `npm run dev` and `nodemon.json`)
2. `certs/localhost-key.pem` and `certs/localhost-cert.pem` exist at the repo root

In production the app continues to serve plain HTTP behind an edge terminator —
this setup is dev-only.

To generate a trusted local cert pair, install [mkcert] and run:

```bash
npm run setup:certs
```

Then start the app as normal:

```bash
npm run dev
```

The startup log will show `https://localhost:7154` once TLS is active. You will
also want to set `AUTH_COOKIE_SECURE=true` in `run-dev.sh` so the session cookie
is marked secure.

[mkcert]: https://github.com/FiloSottile/mkcert

### Production

To mimic the application running in `production` mode locally run:

```bash
npm start
```

### Npm scripts

All available Npm scripts can be seen in [package.json](./package.json)
To view them in your command line run:

```bash
npm run
```

### Update dependencies

To update dependencies use [npm-check-updates](https://github.com/raineorshine/npm-check-updates):

> The following script is a good start. Check out all the options on
> the [npm-check-updates](https://github.com/raineorshine/npm-check-updates)

```bash
ncu --interactive --format group
```

### Formatting

#### Windows prettier issue

If you are having issues with formatting of line breaks on Windows update your global git config by running:

```bash
git config --global core.autocrlf false
```

## Docker

### Development image

> [!TIP]
> For Apple Silicon users, you may need to add `--platform linux/amd64` to the `docker run` command to ensure
> compatibility fEx: `docker build --platform=linux/arm64 --no-cache --tag waste-packaging-regulators-fe`

Build:

```bash
docker build --target development --no-cache --tag waste-packaging-regulators-fe:development .
```

Run:

```bash
docker run -p 3000:3000 waste-packaging-regulators-fe:development
```

### Production image

Build:

```bash
docker build --no-cache --tag waste-packaging-regulators-fe .
```

Run:

```bash
docker run -p 3000:3000 waste-packaging-regulators-fe
```

### Docker Compose

A local environment with:

- Floci (replacing Localstack) for AWS services (S3, SQS)
- Redis
- MongoDB
- This service.
- A commented out backend example.

```bash
docker compose up --build -d
```

The service runs with the [mock API](#mock-api) and mock auth by default, so it needs no backends or Azure AD B2C credentials. To call real backends and sign in through B2C, set `MOCK_API=false` and `MOCK_AUTH=false`, along with the backend base URLs and the B2C settings the app then requires:

```bash
MOCK_API=false MOCK_AUTH=false docker compose up --build -d
```

### Dependabot

We have added an example dependabot configuration file to the repository. You can enable it by renaming
the [.github/example.dependabot.yml](.github/example.dependabot.yml) to `.github/dependabot.yml`

### SonarCloud

Instructions for setting up SonarCloud can be found in [sonar-project.properties](./sonar-project.properties).

## Licence

THIS INFORMATION IS LICENSED UNDER THE CONDITIONS OF THE OPEN GOVERNMENT LICENCE found at:

<http://www.nationalarchives.gov.uk/doc/open-government-licence/version/3>

The following attribution statement MUST be cited in your products and applications when using this information.

> Contains public sector information licensed under the Open Government license v3

### About the licence

The Open Government Licence (OGL) was developed by the Controller of Her Majesty's Stationery Office (HMSO) to enable
information providers in the public sector to license the use and re-use of their information under a common open
licence.

It is designed to encourage use and re-use of information freely and flexibly, with only a few conditions.
