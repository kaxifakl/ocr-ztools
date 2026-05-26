import { defineConfig } from 'vite'
import vue from '@vitejs/plugin-vue'
import { cpSync } from 'node:fs'

export default defineConfig({
  plugins: [
    vue(),
    {
      name: 'copy-plugin-assets',
      writeBundle() {
        cpSync('plugin.json', 'dist/plugin.json')
        cpSync('logo.png', 'dist/logo.png')
        cpSync('preload', 'dist/preload', { recursive: true })
      }
    }
  ],
  base: './',
  optimizeDeps: {
    exclude: ['@paddleocr/paddleocr-js'],
    include: ['clipper-lib', 'js-yaml', '@techstark/opencv-js']
  },
  build: {
    target: 'esnext'
  }
})