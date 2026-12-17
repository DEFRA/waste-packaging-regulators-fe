/**
 * Prepares `.env` for regulator-tooling-stack + host `npm run dev`.
 * Copies `.env.tooling-stack.example` when `.env` is missing and sets
 * TRUSTSTORE_EPR_LOCAL_ROOT_CA from the stack's root CA (for HTTPS to the B2C mock).
 */
import fs from 'node:fs'
import path from 'node:path'
import { fileURLToPath } from 'node:url'

const repoRoot = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '..')
const examplePath = path.join(repoRoot, '.env.tooling-stack.example')
const envPath = path.join(repoRoot, '.env')

const defaultStackDir = path.resolve(
  repoRoot,
  '../waste-packaging-regulator-tests/regulator-tooling-stack'
)
const stackDir = process.env.TOOLING_STACK_DIR
  ? path.resolve(process.env.TOOLING_STACK_DIR)
  : defaultStackDir
const caPath = path.join(stackDir, 'certs', 'https', 'epr-local-root-ca.crt')

if (!fs.existsSync(caPath)) {
  console.error(
    `Could not find tooling-stack root CA at:\n  ${caPath}\n` +
      'Set TOOLING_STACK_DIR to regulator-tooling-stack, or clone waste-packaging-regulator-tests as a sibling of this repo.'
  )
  process.exit(1)
}

const truststoreB64 = fs.readFileSync(caPath).toString('base64')
const truststoreLine = `TRUSTSTORE_EPR_LOCAL_ROOT_CA=${truststoreB64}`

let envText
if (fs.existsSync(envPath)) {
  envText = fs.readFileSync(envPath, 'utf8')
} else if (fs.existsSync(examplePath)) {
  envText = fs.readFileSync(examplePath, 'utf8')
  console.log('Created .env from .env.tooling-stack.example')
} else {
  console.error('Missing .env.tooling-stack.example')
  process.exit(1)
}

const truststorePattern = /^TRUSTSTORE_EPR_LOCAL_ROOT_CA=.*$/m
if (truststorePattern.test(envText)) {
  envText = envText.replace(truststorePattern, truststoreLine)
} else {
  envText = `${envText.trimEnd()}\n\n${truststoreLine}\n`
}

fs.writeFileSync(envPath, envText, 'utf8')
console.log(`Updated ${path.relative(repoRoot, envPath)} with B2C mock TLS trust (${path.relative(stackDir, caPath)})`)