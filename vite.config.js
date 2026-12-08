import { defineConfig } from 'vite'
import { NodePackageImporter } from 'sass-embedded'
import fs from 'node:fs'
import path from 'node:path'
import { fileURLToPath } from 'node:url'

const dirname = path.dirname(fileURLToPath(import.meta.url))
const srcAssets = path.join(
  dirname,
  'node_modules',
  'govuk-frontend',
  'dist',
  'govuk',
  'assets'
)
const dest = path.join(dirname, 'src', 'client', 'static', 'assets')

try {
  fs.cpSync(srcAssets, dest, {
    recursive: true,
    force: false,
    errorOnExist: false,
    filter: (src) =>
      !src.includes(path.join('assets', 'images')) &&
      !src.endsWith('manifest.json')
  })
} catch (e) {
  console.warn('Failed to copy GOV.UK assets:', e)
}

// govuk-frontend's service-navigation emits an IE 9-11 `@media screen and (min-width: 0\0)`
// hack that LightningCSS rejects when minifying CSS.
const stripIeMediaHackPlugin = {
  postcssPlugin: 'strip-ie-media-hack',
  AtRule: {
    media(atRule) {
      if (atRule.params.includes('0\\0')) {
        atRule.remove()
      }
    }
  }
}

export default defineConfig({
  base: '/public',
  publicDir: 'src/client/static',
  build: {
    outDir: '.public',
    manifest: true,
    rolldownOptions: {
      // Preserve relative `$moj-assets-path` image URLs to be resolved at runtime.
      external: (id) => id.startsWith('../../../assets/'),
      input: {
        application: 'src/client/javascripts/application.js',
        applicationCss: 'src/client/stylesheets/application.scss'
      }
    },
    sourcemap: true
  },
  css: {
    postcss: {
      plugins: [stripIeMediaHackPlugin]
    },
    preprocessorOptions: {
      scss: {
        api: 'modern-compiler',
        importers: [new NodePackageImporter(dirname)],
        loadPaths: [
          '.',
          'node_modules',
          'src/client/stylesheets',
          'src/server',
          'src/server/common/components',
          'src/server/common/templates/partials'
        ],
        quietDeps: true,
        sourceMapIncludeSources: true,
        style: 'expanded'
      }
    }
  },
  // Dev server
  server: {}
})
