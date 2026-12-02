import { localeToBcp47 } from '#server/common/helpers/i18n/locales.js'
import { translate } from '#server/common/helpers/i18n/translate.js'

const DATE_TIME_AT_KEY = 'common.dateTime.at'
const UK_TIME_ZONE = 'Europe/London'

function formatDateTime(isoString, locale) {
  if (!isoString) {
    return null
  }

  const bcp47 = localeToBcp47(locale)
  const d = new Date(isoString)
  const datePart = d.toLocaleDateString(bcp47, {
    day: 'numeric',
    month: 'long',
    year: 'numeric',
    timeZone: UK_TIME_ZONE
  })
  const timePart = d.toLocaleTimeString(bcp47, {
    hour: '2-digit',
    minute: '2-digit',
    hour12: false,
    timeZone: UK_TIME_ZONE
  })
  const atWord = translate(locale, DATE_TIME_AT_KEY)

  return `${datePart} ${atWord} ${timePart}`
}

export function formatSubmissionDate(isoString, locale = 'en') {
  return formatDateTime(isoString, locale)
}

export function formatDate(isoString, locale = 'en') {
  if (!isoString) {
    return null
  }

  return new Date(isoString).toLocaleDateString(localeToBcp47(locale), {
    day: 'numeric',
    month: 'long',
    year: 'numeric',
    timeZone: UK_TIME_ZONE
  })
}

export function formatHistoryDate(isoString, locale = 'en') {
  return formatDateTime(isoString, locale)
}
