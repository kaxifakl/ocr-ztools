import { defineConfig } from 'vite'
import vue from '@vitejs/plugin-vue'
import { cpSync, readFileSync, writeFileSync } from 'node:fs'

export default defineConfig({
  plugins: [
    vue(),
    {
      name: 'classic-script-build',
      apply: 'build',
      transformIndexHtml: {
        order: 'post',
        handler(html) {
          return html.replace('<script type="module" crossorigin', '<script defer')
        }
      }
    },
    {
      name: 'copy-plugin-assets',
      writeBundle() {
        const manifest = JSON.parse(readFileSync('plugin.json', 'utf-8'))
        delete manifest.development
        manifest.main = 'index.html'
        writeFileSync('dist/plugin.json', JSON.stringify(manifest, null, 2))
        cpSync('logo.png', 'dist/logo.png')
        cpSync('preload', 'dist/preload', { recursive: true })
      }
    }
  ],
  base: './',
  build: {
    target: 'es2019',
    modulePreload: false,
    rollupOptions: {
      output: {
        format: 'iife',
        entryFileNames: 'assets/index.js',
        assetFileNames: 'assets/[name][extname]'
      }
    }
  }
})
