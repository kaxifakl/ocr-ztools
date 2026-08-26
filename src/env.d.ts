/// <reference types="vite/client" />
/// <reference types="@ztools-center/ztools-api-types" />

declare module '*.vue' {
  import type { DefineComponent } from 'vue'
  const component: DefineComponent<Record<string, never>, Record<string, never>, unknown>
  export default component
}

interface Services {
  writeTextFile: (text: string) => string
  readFileAsBase64: (filePath: string) => string
  baiduOcr: (options: BaiduOcrOptions) => Promise<BaiduOcrResponse>
}

interface BaiduOcrOptions {
  apiKey: string
  secretKey: string
  image: string
  serviceType: 'general_basic' | 'accurate_basic'
  languageType: string
  detectDirection: boolean
}

interface BaiduOcrResponse {
  words: string[]
  logId?: string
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
