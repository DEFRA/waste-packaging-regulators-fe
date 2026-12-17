import { defineConfig } from 'vite'
import { NodePackageImporter } from 'sass-embedded'
import fs from 'node:fs'
import { createRequire } from 'node:module'
import path from 'node:path'
import { fileURLToPath } from 'node:url'

const require = createRequire(import.meta.url)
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
const outDir = '.public'
/** Default Vite HMR WebSocket port when `VITE_HMR_PORT` is unset. */
const DEFAULT_VITE_HMR_PORT = 24678
const IE_MEDIA_HACK_MIN_WIDTH = String.raw`0\0`
const wrcImagesDir = path.join(
  path.dirname(
    require.resolve('@defra/waste-regulator-components-fe/package.json')
  ),
  'dist',
  'wrc',
  'assets',
  'images'
)

const IMAGE_CONTENT_TYPES = {
  '.ico': 'image/x-icon',
  '.png': 'image/png',
  '.svg': 'image/svg+xml'
}

const wrcStaticImagesPlugin = {
  name: 'wrc-static-images',
  configureServer(server) {
    const allowedImages = new Set(fs.readdirSync(wrcImagesDir))
    server.middlewares.use((req, res, next) => {
      const pathname = (req.url ?? '').split('?')[0]
      const match = /^(?:\/public)?\/assets\/images\/([^/]+)$/.exec(pathname)
      if (!match || !allowedImages.has(match[1])) {
        next()
        return
      }
      const ext = path.extname(match[1])
      res.setHeader(
        'Content-Type',
        IMAGE_CONTENT_TYPES[ext] ?? 'application/octet-stream'
      )
      fs.createReadStream(path.join(wrcImagesDir, match[1])).pipe(res)
    })
  },
  writeBundle() {
    fs.cpSync(wrcImagesDir, path.join(dirname, outDir, 'assets', 'images'), {
      recursive: true,
      force: true
    })
  }
}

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
      if (atRule.params.includes(IE_MEDIA_HACK_MIN_WIDTH)) {
        atRule.remove()
      }
    }
  }
}

export default defineConfig({
  base: '/public',
  publicDir: 'src/client/static',
  plugins: [wrcStaticImagesPlugin],
  build: {
    outDir,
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
          'src/server/common/templates/partials'
        ],
        quietDeps: true,
        sourceMapIncludeSources: true,
        style: 'expanded'
      }
    }
  },
  // Dev server (middleware mode in router.js). Vite uses a separate WebSocket
  // for HMR — set VITE_HMR_PORT or VITE_HMR=false in .env.
  server: {
    hmr:
      process.env.VITE_HMR === 'false'
        ? false
        : {
            port: process.env.VITE_HMR_PORT
              ? Number(process.env.VITE_HMR_PORT)
              : DEFAULT_VITE_HMR_PORT
          }
  }
})
