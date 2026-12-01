const STORAGE_KEY = 'regulator-auth-revoked'
const LOGOUT_LINK_SELECTOR = 'a[href*="/logout"]'
const LOCALHOST_HOSTNAMES = new Set(['localhost', '127.0.0.1'])
const ALLOWED_RETURN_PATHS = [
  '/signed-out',
  '/dashboard/signed-out',
  '/manage-waste-dashboard/signed-out',
  '/certificates-of-compliance/signed-out'
]
const DIGIT_CHARS = ['0', '1', '2', '3', '4', '5', '6', '7', '8', '9']

let logoutUrl = '/logout'

function parseHttpUrl(rawUrl) {
  if (!rawUrl) {
    return null
  }

  try {
    const parsed = new URL(rawUrl)
    return parsed.protocol === 'http:' || parsed.protocol === 'https:'
      ? parsed
      : null
  } catch {
    return null
  }
}

function getAllowedReturnPath(pathname) {
  const normalised = pathname.endsWith('/') ? pathname.slice(0, -1) : pathname
  for (const allowed of ALLOWED_RETURN_PATHS) {
    if (allowed === normalised) {
      return allowed
    }
  }
  return null
}

function getAllowedLangQuery(lang) {
  if (lang === 'cy') {
    return '?lang=cy'
  }
  if (lang === 'en') {
    return '?lang=en'
  }
  return ''
}

function formatLocalPort(rawPort) {
  if (!rawPort) {
    return ''
  }

  let cleanPort = ':'
  for (const char of rawPort) {
    for (const digit of DIGIT_CHARS) {
      if (digit === char) {
        cleanPort += digit
      }
    }
  }
  return cleanPort
}

function buildLocalDevReturnToUrl(parsed, safePath) {
  const protocol = parsed.protocol === 'https:' ? 'https://' : 'http://'
  const hostname = parsed.hostname === '127.0.0.1' ? '127.0.0.1' : 'localhost'
  const port = formatLocalPort(parsed.port)

  return `${protocol}${hostname}${port}${safePath}`
}

function getSafeReturnToUrl(rawReturnTo) {
  const parsed = parseHttpUrl(rawReturnTo)
  if (!parsed) {
    return null
  }

  const allowedPath = getAllowedReturnPath(parsed.pathname)
  if (!allowedPath) {
    return null
  }

  const safePath = `${allowedPath}${getAllowedLangQuery(parsed.searchParams.get('lang'))}`
  const { origin: currentOrigin, hostname: currentHostname } = window.location

  if (currentOrigin && parsed.origin === currentOrigin) {
    return safePath
  }

  if (
    LOCALHOST_HOSTNAMES.has(currentHostname) &&
    LOCALHOST_HOSTNAMES.has(parsed.hostname)
  ) {
    return buildLocalDevReturnToUrl(parsed, safePath)
  }

  return null
}

function markAuthRevoked() {
  try {
    localStorage.setItem(STORAGE_KEY, String(Date.now()))
  } catch {
    // localStorage may be unavailable
  }
}

function clearAuthRevoked() {
  try {
    localStorage.removeItem(STORAGE_KEY)
  } catch {
    // localStorage may be unavailable
  }
}

function redirectIfRevoked() {
  if (!document.querySelector(LOGOUT_LINK_SELECTOR)) {
    return
  }

  try {
    if (localStorage.getItem(STORAGE_KEY)) {
      window.location.href = logoutUrl
    }
  } catch {
    // localStorage may be unavailable
  }
}

async function recheckAuthOnVisible() {
  if (document.visibilityState !== 'visible') {
    return
  }

  if (!document.querySelector(LOGOUT_LINK_SELECTOR)) {
    return
  }

  try {
    const response = await fetch(
      `${window.location.pathname}${window.location.search}`,
      {
        credentials: 'same-origin',
        cache: 'no-store',
        headers: { Accept: 'text/html' }
      }
    )
    const html = await response.text()
    if (!html.includes('/logout')) {
      window.location.reload()
    }
  } catch {
    // fetch may fail when offline
  }
}

export function initRegulatorSessionSync() {
  logoutUrl = '/logout'

  if (window.location.pathname.includes('/signed-out')) {
    markAuthRevoked()

    const returnTo = new URLSearchParams(window.location.search).get('returnTo')
    const safeReturnTo = getSafeReturnToUrl(returnTo)
    if (safeReturnTo) {
      window.location.replace(safeReturnTo)
    }
    return
  }

  const logoutLinks = document.querySelectorAll(LOGOUT_LINK_SELECTOR)

  if (logoutLinks.length > 0) {
    logoutUrl = logoutLinks[0].getAttribute('href') || '/logout'
    clearAuthRevoked()
  }

  logoutLinks.forEach((link) => {
    link.addEventListener('click', () => markAuthRevoked())
  })

  window.addEventListener('storage', (event) => {
    if (event.key === STORAGE_KEY && event.newValue) {
      redirectIfRevoked()
    }
  })

  document.addEventListener('visibilitychange', async () => {
    if (document.visibilityState === 'visible') {
      redirectIfRevoked()
      await recheckAuthOnVisible()
    }
  })
}
