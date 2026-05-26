/// <reference types="vite/client" />
/// <reference types="@ztools-center/ztools-api-types" />

declare module '*.vue' {
  import type { DefineComponent } from 'vue'
  const component: DefineComponent<Record<string, never>, Record<string, never>, unknown>
  export default component
}

interface Services {
  readFile: (file: string) => string
  writeTextFile: (text: string) => string
  writeImageFile: (base64Url: string) => string | undefined
  readFileAsBase64: (filePath: string) => string
  readFileAsRawBase64: (filePath: string) => string
  fetchUrl: (url: string) => Promise<ArrayBuffer>
}

declare global {
  interface OcrResult {
    text: string
    error: string
    status: 'idle' | 'recognizing' | 'success' | 'fail'
  }

  interface Window {
    services: Services
  }
}

export {}