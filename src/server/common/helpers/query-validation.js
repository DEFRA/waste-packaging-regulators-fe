const LANG_PATTERN = /^[a-z]{2,3}(?:-[a-z0-9]{1,8}){0,3}$/i

export function assertOptionalAllowedValue(value, allowed, name) {
  if (value !== undefined && !allowed.includes(value)) {
    throw new Error(`Invalid ${name}`)
  }
}

export function assertOptionalPattern(
  value,
  pattern,
  name,
  { allowEmpty = false } = {}
) {
  if (value === undefined || (allowEmpty && value === '')) {
    return
  }
  if (typeof value !== 'string' || !pattern.test(value)) {
    throw new Error(`Invalid ${name}`)
  }
}

export function assertOptionalString(value, name) {
  if (value !== undefined && typeof value !== 'string') {
    throw new Error(`Invalid ${name}`)
  }
}

export function assertOptionalLang(value) {
  assertOptionalPattern(value, LANG_PATTERN, 'lang')
}
